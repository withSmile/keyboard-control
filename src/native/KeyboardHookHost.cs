using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace KeyboardHookHost
{
    internal static class Program
    {
        private const int WH_KEYBOARD_LL = 13;
        private const int HC_ACTION = 0;
        private const int WM_KEYDOWN = 0x0100;
        private const int WM_KEYUP = 0x0101;
        private const int WM_SYSKEYDOWN = 0x0104;
        private const int WM_SYSKEYUP = 0x0105;
        private const uint WM_QUIT = 0x0012;
        private const uint KEYEVENTF_KEYUP = 0x0002;

        private const int VK_LSHIFT = 0xA0;
        private const int VK_RSHIFT = 0xA1;
        private const int VK_LCONTROL = 0xA2;
        private const int VK_RCONTROL = 0xA3;
        private const int VK_LMENU = 0xA4;
        private const int VK_RMENU = 0xA5;
        private const int VK_LWIN = 0x5B;
        private const int VK_RWIN = 0x5C;
        private const int VK_F24 = 0x87;

        private const int MOD_CTRL = 1;
        private const int MOD_ALT = 2;
        private const int MOD_SHIFT = 4;
        private const int MOD_WIN = 8;

        private static readonly HashSet<int> BlockedKeys = new HashSet<int>();
        private static readonly List<BlockedCombo> BlockedCombos = new List<BlockedCombo>();
        private static readonly HashSet<int> PressedModifiers = new HashSet<int>();
        private static readonly HashSet<int> SuppressedUntilUp = new HashSet<int>();
        private static readonly LowLevelKeyboardProc HookCallback = HandleKeyboardEvent;

        private static IntPtr hookHandle = IntPtr.Zero;
        private static uint messageThreadId;
        private static int blockedEventCount;
        private static bool selfTest;
        private static bool captureMode;
        private static string captureKind;
        private static bool captureCompleted;
        private static bool captureSelfTest;

        private sealed class BlockedCombo
        {
            public int Modifiers;
            public int Key;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KbdLlHookStruct
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public UIntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct Point
        {
            public int X;
            public int Y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct Msg
        {
            public IntPtr HWnd;
            public uint Message;
            public UIntPtr WParam;
            public IntPtr LParam;
            public uint Time;
            public Point Pt;
        }

        private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc callback, IntPtr module, uint threadId);

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool UnhookWindowsHookEx(IntPtr hook);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hook, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern int GetMessage(out Msg message, IntPtr window, uint minFilter, uint maxFilter);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool PostThreadMessage(uint threadId, uint message, UIntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extraInfo);

        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr GetModuleHandle(string moduleName);

        private static int Main(string[] args)
        {
            Console.SetOut(new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true });
            selfTest = args.Length > 0 && args[0] == "--self-test";
            captureMode = args.Length > 0 && args[0] == "--capture";
            captureSelfTest = captureMode && args.Length > 3 && args[3] == "--self-test";

            int parentPid = 0;
            if (selfTest)
            {
                BlockedKeys.Add(VK_F24);
            }
            else if (captureMode)
            {
                captureKind = args.Length > 1 ? args[1] : "";
                if ((captureKind != "single" && captureKind != "combo") || args.Length < 3 || !int.TryParse(args[2], out parentPid))
                {
                    Console.Error.WriteLine("ERROR invalid capture arguments");
                    return 64;
                }
            }
            else if (args.Length < 3 || !int.TryParse(args[0], out parentPid))
            {
                Console.Error.WriteLine("ERROR invalid arguments");
                return 64;
            }
            else
            {
                ParseKeys(args[1]);
                ParseCombos(args[2]);
            }

            messageThreadId = GetCurrentThreadId();
            hookHandle = SetWindowsHookEx(WH_KEYBOARD_LL, HookCallback, IntPtr.Zero, 0);
            if (hookHandle == IntPtr.Zero)
            {
                Console.Error.WriteLine("ERROR hook " + Marshal.GetLastWin32Error());
                return 2;
            }

            if (selfTest)
            {
                StartSelfTest();
            }
            else if (captureSelfTest)
            {
                StartCaptureSelfTest();
            }
            else
            {
                StartParentMonitor(parentPid);
            }

            Console.WriteLine("READY " + Process.GetCurrentProcess().Id);

            Application.Run();

            if (hookHandle != IntPtr.Zero)
            {
                UnhookWindowsHookEx(hookHandle);
                hookHandle = IntPtr.Zero;
            }

            if (selfTest)
            {
                bool passed = blockedEventCount >= 2;
                Console.WriteLine("SELFTEST " + (passed ? "PASS" : "FAIL") + " " + blockedEventCount);
                return passed ? 0 : 3;
            }
            if (captureSelfTest)
            {
                Console.WriteLine("CAPTURETEST " + (captureCompleted ? "PASS" : "FAIL"));
                return captureCompleted ? 0 : 4;
            }

            return 0;
        }

        private static void ParseKeys(string value)
        {
            if (String.IsNullOrWhiteSpace(value) || value == "-") return;

            foreach (string item in value.Split(','))
            {
                int key;
                if (int.TryParse(item, out key)) BlockedKeys.Add(key);
            }
        }

        private static void ParseCombos(string value)
        {
            if (String.IsNullOrWhiteSpace(value) || value == "-") return;

            foreach (string item in value.Split(';'))
            {
                string[] parts = item.Split(':');
                int modifiers;
                int key;
                if (parts.Length == 2 && int.TryParse(parts[0], out modifiers) && int.TryParse(parts[1], out key))
                {
                    BlockedCombos.Add(new BlockedCombo { Modifiers = modifiers, Key = key });
                }
            }
        }

        private static IntPtr HandleKeyboardEvent(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode < HC_ACTION) return CallNextHookEx(hookHandle, nCode, wParam, lParam);

            int message = unchecked((int)wParam.ToInt64());
            bool isDown = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
            bool isUp = message == WM_KEYUP || message == WM_SYSKEYUP;
            if (!isDown && !isUp) return CallNextHookEx(hookHandle, nCode, wParam, lParam);

            KbdLlHookStruct data = (KbdLlHookStruct)Marshal.PtrToStructure(lParam, typeof(KbdLlHookStruct));
            int key = unchecked((int)data.vkCode);
            UpdateModifierState(key, isDown);

            if (captureMode)
            {
                if (!captureCompleted && isDown)
                {
                    bool isModifier = IsModifier(key);
                    if (captureKind == "single" || !isModifier)
                    {
                        int modifiers = captureKind == "combo" ? CurrentModifierMask() : 0;
                        captureCompleted = true;
                        Console.WriteLine("CAPTURE " + modifiers + ":" + key);
                    }
                }
                return new IntPtr(1);
            }

            bool blocked = BlockedKeys.Contains(key);
            if (!blocked && isDown && IsBlockedCombo(key))
            {
                SuppressedUntilUp.Add(key);
                blocked = true;
            }
            else if (!blocked && isUp && SuppressedUntilUp.Remove(key))
            {
                blocked = true;
            }

            if (blocked)
            {
                Interlocked.Increment(ref blockedEventCount);
                return new IntPtr(1);
            }

            return CallNextHookEx(hookHandle, nCode, wParam, lParam);
        }

        private static void UpdateModifierState(int key, bool isDown)
        {
            if (!IsModifier(key)) return;
            if (isDown) PressedModifiers.Add(key);
            else PressedModifiers.Remove(key);
        }

        private static bool IsModifier(int key)
        {
            return key == VK_LSHIFT || key == VK_RSHIFT ||
                   key == VK_LCONTROL || key == VK_RCONTROL ||
                   key == VK_LMENU || key == VK_RMENU ||
                   key == VK_LWIN || key == VK_RWIN;
        }

        private static int CurrentModifierMask()
        {
            int mask = 0;
            if (PressedModifiers.Contains(VK_LCONTROL) || PressedModifiers.Contains(VK_RCONTROL)) mask |= MOD_CTRL;
            if (PressedModifiers.Contains(VK_LMENU) || PressedModifiers.Contains(VK_RMENU)) mask |= MOD_ALT;
            if (PressedModifiers.Contains(VK_LSHIFT) || PressedModifiers.Contains(VK_RSHIFT)) mask |= MOD_SHIFT;
            if (PressedModifiers.Contains(VK_LWIN) || PressedModifiers.Contains(VK_RWIN)) mask |= MOD_WIN;
            return mask;
        }

        private static bool IsBlockedCombo(int key)
        {
            int modifiers = CurrentModifierMask();
            foreach (BlockedCombo combo in BlockedCombos)
            {
                if (combo.Key == key && combo.Modifiers == modifiers) return true;
            }
            return false;
        }

        private static void StartParentMonitor(int parentPid)
        {
            Thread monitor = new Thread(delegate()
            {
                while (true)
                {
                    Thread.Sleep(750);
                    try
                    {
                        Process parent = Process.GetProcessById(parentPid);
                        if (parent.HasExited) break;
                    }
                    catch
                    {
                        break;
                    }
                }
                Application.Exit();
            });
            monitor.IsBackground = true;
            monitor.Start();
        }

        private static void StartSelfTest()
        {
            Thread test = new Thread(delegate()
            {
                Thread.Sleep(200);
                keybd_event(VK_F24, 0, 0, UIntPtr.Zero);
                keybd_event(VK_F24, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                Thread.Sleep(300);
                Application.Exit();
            });
            test.IsBackground = true;
            test.Start();
        }

        private static void StartCaptureSelfTest()
        {
            Thread test = new Thread(delegate()
            {
                Thread.Sleep(200);
                if (captureKind == "combo") keybd_event(VK_LCONTROL, 0, 0, UIntPtr.Zero);
                keybd_event(VK_F24, 0, 0, UIntPtr.Zero);
                keybd_event(VK_F24, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                if (captureKind == "combo") keybd_event(VK_LCONTROL, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                Thread.Sleep(300);
                Application.Exit();
            });
            test.IsBackground = true;
            test.Start();
        }
    }
}

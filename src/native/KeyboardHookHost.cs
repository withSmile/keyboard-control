using System;
using System.ComponentModel;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text.RegularExpressions;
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
        private const int SDDL_REVISION_1 = 1;
        private const int SE_KERNEL_OBJECT = 6;
        private const uint LABEL_SECURITY_INFORMATION = 0x00000010;
        private const string DefaultPipeName = "SentinelAssistant.KeyboardHook";

        private static readonly object StateLock = new object();
        private static readonly object WriterLock = new object();
        private static readonly HashSet<int> BlockedKeys = new HashSet<int>();
        private static readonly List<BlockedCombo> BlockedCombos = new List<BlockedCombo>();
        private static readonly HashSet<int> PressedModifiers = new HashSet<int>();
        private static readonly HashSet<int> SuppressedUntilUp = new HashSet<int>();
        private static readonly LowLevelKeyboardProc HookCallback = HandleKeyboardEvent;

        private static IntPtr hookHandle = IntPtr.Zero;
        private static int blockedEventCount;
        private static bool selfTest;
        private static bool brokerMode;
        private static bool hookEnabled;
        private static bool captureMode;
        private static string captureKind;
        private static bool captureCompleted;
        private static bool captureSelfTest;
        private static StreamWriter clientWriter;
        private static string pipeName = DefaultPipeName;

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

        private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc callback, IntPtr module, uint threadId);

        [DllImport("user32.dll")]
        private static extern IntPtr CallNextHookEx(IntPtr hook, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool UnhookWindowsHookEx(IntPtr hook);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extraInfo);

        [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool ConvertStringSecurityDescriptorToSecurityDescriptor(
            string stringSecurityDescriptor,
            int stringSDRevision,
            out IntPtr securityDescriptor,
            IntPtr securityDescriptorSize);

        [DllImport("advapi32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool GetSecurityDescriptorSacl(
            IntPtr securityDescriptor,
            [MarshalAs(UnmanagedType.Bool)] out bool saclPresent,
            out IntPtr sacl,
            [MarshalAs(UnmanagedType.Bool)] out bool saclDefaulted);

        [DllImport("advapi32.dll", SetLastError = true)]
        private static extern uint SetSecurityInfo(
            IntPtr handle,
            int objectType,
            uint securityInfo,
            IntPtr owner,
            IntPtr group,
            IntPtr dacl,
            IntPtr sacl);

        [DllImport("kernel32.dll")]
        private static extern IntPtr LocalFree(IntPtr memory);

        private static int Main(string[] args)
        {
            Console.SetOut(new StreamWriter(Console.OpenStandardOutput()) { AutoFlush = true });
            selfTest = args.Length > 0 && args[0] == "--self-test";
            brokerMode = args.Length > 0 && args[0] == "--server";
            captureMode = args.Length > 0 && args[0] == "--capture";
            captureSelfTest = captureMode && args.Length > 3 && args[3] == "--self-test";

            if (brokerMode)
            {
                if (args.Length > 1)
                {
                    if (!Regex.IsMatch(args[1], @"^SentinelAssistant\.KeyboardHook\.[A-Za-z0-9.-]{1,64}$")) return 64;
                    pipeName = args[1];
                }
                return RunBroker();
            }

            int parentPid = 0;
            if (selfTest)
            {
                BlockedKeys.Add(VK_F24);
                hookEnabled = true;
            }
            else if (captureMode)
            {
                captureKind = args.Length > 1 ? args[1] : "";
                if ((captureKind != "single" && captureKind != "combo") || args.Length < 3 || !int.TryParse(args[2], out parentPid)) return 64;
                captureSelfTest = args.Length > 3 && args[3] == "--self-test";
            }
            else if (args.Length < 3 || !int.TryParse(args[0], out parentPid))
            {
                return 64;
            }
            else
            {
                SetRules(args[1], args[2]);
                hookEnabled = true;
            }

            if (!InstallKeyboardHook()) return 2;
            if (selfTest) StartSelfTest();
            else if (captureSelfTest) StartCaptureSelfTest();
            else StartParentMonitor(parentPid);

            Console.WriteLine("READY " + Process.GetCurrentProcess().Id);
            Application.Run();
            RemoveKeyboardHook();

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

        private static int RunBroker()
        {
            LogBrokerMessage("Broker starting as " + WindowsIdentity.GetCurrent().Name + ".");
            bool createdNew;
            using (Mutex mutex = new Mutex(true, "Local\\" + pipeName, out createdNew))
            {
                if (!createdNew)
                {
                    LogBrokerMessage("Another Broker instance owns the session mutex.");
                    return 0;
                }
                if (!InstallKeyboardHook())
                {
                    LogBrokerMessage("Keyboard hook installation failed with error " + Marshal.GetLastWin32Error() + ".");
                    return 2;
                }
                LogBrokerMessage("Keyboard hook installed; starting pipe server.");
                Thread pipeThread = new Thread(RunPipeServer);
                pipeThread.IsBackground = true;
                pipeThread.Start();
                Console.WriteLine("READY " + Process.GetCurrentProcess().Id);
                Application.Run();
                RemoveKeyboardHook();
                return 0;
            }
        }

        private static bool InstallKeyboardHook()
        {
            hookHandle = SetWindowsHookEx(WH_KEYBOARD_LL, HookCallback, IntPtr.Zero, 0);
            if (hookHandle != IntPtr.Zero) return true;
            Console.Error.WriteLine("ERROR hook " + Marshal.GetLastWin32Error());
            return false;
        }

        private static void RemoveKeyboardHook()
        {
            if (hookHandle == IntPtr.Zero) return;
            UnhookWindowsHookEx(hookHandle);
            hookHandle = IntPtr.Zero;
        }

        private static PipeSecurity CreatePipeSecurity()
        {
            SecurityIdentifier userSid = WindowsIdentity.GetCurrent().User;
            PipeSecurity security = new PipeSecurity();
            security.SetAccessRuleProtection(true, false);
            security.AddAccessRule(new PipeAccessRule(
                userSid,
                PipeAccessRights.FullControl,
                AccessControlType.Allow));
            return security;
        }

        private static void SetMediumIntegrityLabel(NamedPipeServerStream pipe)
        {
            IntPtr descriptor = IntPtr.Zero;
            try
            {
                if (!ConvertStringSecurityDescriptorToSecurityDescriptor(
                    "S:(ML;;NW;;;ME)", SDDL_REVISION_1, out descriptor, IntPtr.Zero))
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                bool present;
                bool defaulted;
                IntPtr sacl;
                if (!GetSecurityDescriptorSacl(descriptor, out present, out sacl, out defaulted) || !present)
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                uint result = SetSecurityInfo(
                    pipe.SafePipeHandle.DangerousGetHandle(),
                    SE_KERNEL_OBJECT,
                    LABEL_SECURITY_INFORMATION,
                    IntPtr.Zero,
                    IntPtr.Zero,
                    IntPtr.Zero,
                    sacl);
                if (result != 0) throw new Win32Exception(unchecked((int)result));
            }
            finally
            {
                if (descriptor != IntPtr.Zero) LocalFree(descriptor);
            }
        }

        private static void RunPipeServer()
        {
            while (true)
            {
                try
                {
                    using (NamedPipeServerStream pipe = new NamedPipeServerStream(
                        pipeName,
                        PipeDirection.InOut,
                        1,
                        PipeTransmissionMode.Byte,
                        PipeOptions.WriteThrough,
                        4096,
                        4096,
                        CreatePipeSecurity(),
                        HandleInheritability.None,
                        PipeAccessRights.TakeOwnership))
                    {
                        LogBrokerMessage("Named pipe created; applying medium integrity label.");
                        SetMediumIntegrityLabel(pipe);
                        LogBrokerMessage("Named pipe is ready for the standard-user client.");
                        pipe.WaitForConnection();
                        using (StreamReader reader = new StreamReader(pipe))
                        using (StreamWriter writer = new StreamWriter(pipe) { AutoFlush = true })
                        {
                            lock (WriterLock) clientWriter = writer;
                            SendLine("HELLO\t" + Process.GetCurrentProcess().Id);
                            string line;
                            while ((line = reader.ReadLine()) != null)
                            {
                                if (line.Length > 4096) { SendLine("ERROR\tcommand-too-long"); continue; }
                                HandleCommand(line);
                            }
                        }
                    }
                }
                catch (IOException) { }
                catch (Exception error)
                {
                    LogBrokerFailure(error);
                    Environment.Exit(5);
                }
                finally
                {
                    lock (WriterLock) clientWriter = null;
                    DisableHookState();
                }
                Thread.Sleep(100);
            }
        }

        private static void LogBrokerFailure(Exception error)
        {
            LogBrokerMessage(error.ToString());
        }

        private static void LogBrokerMessage(string message)
        {
            try
            {
                string directory = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),
                    "SentinelAssistant");
                Directory.CreateDirectory(directory);
                File.AppendAllText(
                    Path.Combine(directory, "hook-broker.log"),
                    DateTime.Now.ToString("s") + " " + message + Environment.NewLine);
            }
            catch { }
        }

        private static void HandleCommand(string command)
        {
            string[] parts = command.Split(new[] { '\t' }, 3);
            switch (parts[0])
            {
                case "PING":
                    SendLine("OK\tPING");
                    break;
                case "SET":
                    if (parts.Length != 3 || !SetRules(parts[1], parts[2])) { SendLine("ERROR\tinvalid-rules"); break; }
                    SendLine("OK\tSET");
                    break;
                case "ENABLE":
                    lock (StateLock) hookEnabled = true;
                    SendLine("OK\tENABLE");
                    break;
                case "DISABLE":
                    DisableHookState();
                    SendLine("OK\tDISABLE");
                    break;
                case "STATUS":
                    lock (StateLock) SendLine("STATUS\t" + (hookEnabled ? "1" : "0") + "\t" + blockedEventCount);
                    break;
                case "CAPTURE":
                    if (parts.Length < 2 || (parts[1] != "single" && parts[1] != "combo")) { SendLine("ERROR\tinvalid-capture-kind"); break; }
                    lock (StateLock)
                    {
                        captureKind = parts[1];
                        captureCompleted = false;
                        captureMode = true;
                        PressedModifiers.Clear();
                    }
                    SendLine("OK\tCAPTURE");
                    break;
                case "CANCEL_CAPTURE":
                    lock (StateLock) captureMode = false;
                    SendLine("OK\tCANCEL_CAPTURE");
                    break;
                default:
                    SendLine("ERROR\tunknown-command");
                    break;
            }
        }

        private static bool SetRules(string keysValue, string combosValue)
        {
            HashSet<int> keys = new HashSet<int>();
            List<BlockedCombo> combos = new List<BlockedCombo>();
            if (keysValue != "-")
            {
                string[] entries = keysValue.Split(',');
                if (entries.Length > 255) return false;
                foreach (string entry in entries)
                {
                    int key;
                    if (!int.TryParse(entry, out key) || key < 1 || key > 255) return false;
                    keys.Add(key);
                }
            }
            if (combosValue != "-")
            {
                string[] entries = combosValue.Split(';');
                if (entries.Length > 64) return false;
                foreach (string entry in entries)
                {
                    string[] fields = entry.Split(':');
                    int modifiers;
                    int key;
                    if (fields.Length != 2 || !int.TryParse(fields[0], out modifiers) || !int.TryParse(fields[1], out key) || modifiers < 1 || modifiers > 15 || key < 1 || key > 255) return false;
                    combos.Add(new BlockedCombo { Modifiers = modifiers, Key = key });
                }
            }
            lock (StateLock)
            {
                BlockedKeys.Clear();
                foreach (int key in keys) BlockedKeys.Add(key);
                BlockedCombos.Clear();
                BlockedCombos.AddRange(combos);
                SuppressedUntilUp.Clear();
            }
            return true;
        }

        private static void DisableHookState()
        {
            lock (StateLock)
            {
                hookEnabled = false;
                captureMode = false;
                PressedModifiers.Clear();
                SuppressedUntilUp.Clear();
            }
        }

        private static void SendLine(string value)
        {
            lock (WriterLock)
            {
                try { if (clientWriter != null) clientWriter.WriteLine(value); }
                catch (IOException) { }
                catch (ObjectDisposedException) { }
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
            lock (StateLock)
            {
                UpdateModifierState(key, isDown);
                if (captureMode)
                {
                    if (!captureCompleted && isDown && (captureKind == "single" || !IsModifier(key)))
                    {
                        int modifiers = captureKind == "combo" ? CurrentModifierMask() : 0;
                        captureCompleted = true;
                        captureMode = false;
                        if (brokerMode) SendLine("CAPTURE\t" + modifiers + ":" + key);
                        else Console.WriteLine("CAPTURE " + modifiers + ":" + key);
                    }
                    return new IntPtr(1);
                }
                if (!hookEnabled) return CallNextHookEx(hookHandle, nCode, wParam, lParam);

                bool blocked = BlockedKeys.Contains(key);
                if (!blocked && isDown && IsBlockedCombo(key)) { SuppressedUntilUp.Add(key); blocked = true; }
                else if (!blocked && isUp && SuppressedUntilUp.Remove(key)) blocked = true;
                if (blocked) { Interlocked.Increment(ref blockedEventCount); return new IntPtr(1); }
            }
            return CallNextHookEx(hookHandle, nCode, wParam, lParam);
        }

        private static void UpdateModifierState(int key, bool isDown)
        {
            if (!IsModifier(key)) return;
            if (isDown) PressedModifiers.Add(key); else PressedModifiers.Remove(key);
        }

        private static bool IsModifier(int key)
        {
            return key == VK_LSHIFT || key == VK_RSHIFT || key == VK_LCONTROL || key == VK_RCONTROL ||
                   key == VK_LMENU || key == VK_RMENU || key == VK_LWIN || key == VK_RWIN;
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
            foreach (BlockedCombo combo in BlockedCombos) if (combo.Key == key && combo.Modifiers == modifiers) return true;
            return false;
        }

        private static void StartParentMonitor(int parentPid)
        {
            Thread monitor = new Thread(delegate()
            {
                while (true)
                {
                    Thread.Sleep(750);
                    try { if (Process.GetProcessById(parentPid).HasExited) break; }
                    catch { break; }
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

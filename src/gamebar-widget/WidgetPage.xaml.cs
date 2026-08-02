using Microsoft.Gaming.XboxGameBar;
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Windows.Data.Json;
using Windows.Storage;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;
using Windows.UI.Xaml.Navigation;

namespace KeyboardControl.GameBarWidget
{
    public sealed partial class WidgetPage : Page
    {
        private readonly DispatcherTimer clockTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        private readonly DispatcherTimer stateTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        private XboxGameBarWidget widget;
        private string lastState = string.Empty;

        public WidgetPage()
        {
            InitializeComponent();
            clockTimer.Tick += (sender, args) => UpdateClock();
            stateTimer.Tick += async (sender, args) => await LoadStateAsync();
            Loaded += OnLoaded;
            Unloaded += OnUnloaded;
        }

        protected override void OnNavigatedTo(NavigationEventArgs e)
        {
            widget = e.Parameter as XboxGameBarWidget;
        }

        private async void OnLoaded(object sender, RoutedEventArgs e)
        {
            UpdateClock();
            clockTimer.Start();
            stateTimer.Start();
            await LoadStateAsync();
        }

        private void OnUnloaded(object sender, RoutedEventArgs e)
        {
            clockTimer.Stop();
            stateTimer.Stop();
            widget = null;
        }

        private void UpdateClock()
        {
            ClockText.Text = DateTime.Now.ToString("HH:mm:ss");
        }

        private async Task LoadStateAsync()
        {
            try
            {
                StorageFile file = await ApplicationData.Current.LocalFolder.GetFileAsync("widget-state.json");
                string json = await FileIO.ReadTextAsync(file);
                if (json == lastState) return;

                JsonObject state = JsonObject.Parse(json);
                JsonObject context = ReadObject(state, "context");
                JsonObject dailyPasswords = ReadObject(state, "dailyPasswords");
                PasswordsPanel.Visibility = Visibility.Visible;

                var passwords = new List<PasswordEntry>();
                if (dailyPasswords != null && dailyPasswords.ContainsKey("entries") && dailyPasswords["entries"].ValueType == JsonValueType.Array)
                {
                    foreach (IJsonValue item in dailyPasswords["entries"].GetArray())
                    {
                        if (item.ValueType != JsonValueType.Object) continue;
                        JsonObject entry = item.GetObject();
                        string mapName = ReadString(entry, "mapName");
                        string secret = ReadString(entry, "secret");
                        if (!string.IsNullOrWhiteSpace(mapName) && !string.IsNullOrWhiteSpace(secret))
                        {
                            passwords.Add(new PasswordEntry { MapName = mapName, Secret = secret });
                        }
                    }
                }

                PasswordsList.ItemsSource = passwords;
                EmptyText.Visibility = passwords.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
                ConnectionText.Text = dailyPasswords != null && ReadBoolean(dailyPasswords, "stale", false)
                    ? "离线缓存"
                    : "已连接";
                lastState = json;
            }
            catch (System.IO.FileNotFoundException)
            {
                ConnectionText.Text = "请启动主程序";
            }
            catch
            {
                ConnectionText.Text = "同步异常";
            }
        }

        private static JsonObject ReadObject(JsonObject value, string key)
        {
            return value != null && value.ContainsKey(key) && value[key].ValueType == JsonValueType.Object
                ? value[key].GetObject()
                : null;
        }

        private static bool ReadBoolean(JsonObject value, string key, bool fallback)
        {
            return value != null && value.ContainsKey(key) && value[key].ValueType == JsonValueType.Boolean
                ? value[key].GetBoolean()
                : fallback;
        }

        private static string ReadString(JsonObject value, string key)
        {
            return value != null && value.ContainsKey(key) && value[key].ValueType == JsonValueType.String
                ? value[key].GetString()
                : string.Empty;
        }

        private sealed class PasswordEntry
        {
            public string MapName { get; set; }
            public string Secret { get; set; }
        }
    }
}

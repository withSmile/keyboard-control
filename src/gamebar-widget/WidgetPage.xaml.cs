using Microsoft.Gaming.XboxGameBar;
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using Windows.Data.Json;
using Windows.Storage;
using Windows.UI;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;
using Windows.UI.Xaml.Media;
using Windows.UI.Xaml.Navigation;

namespace KeyboardControl.GameBarWidget
{
    public sealed partial class WidgetPage : Page
    {
        private readonly DispatcherTimer clockTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        private readonly DispatcherTimer stateTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        private XboxGameBarWidget widget;
        private string lastState = string.Empty;
        private List<PasswordEntry> currentPasswords = new List<PasswordEntry>();

        public WidgetPage()
        {
            InitializeComponent();
            clockTimer.Tick += (sender, args) => UpdateClock();
            stateTimer.Tick += async (sender, args) => await LoadStateAsync();
            PasswordsPanel.SizeChanged += (sender, args) => UpdatePasswordWidths();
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
            DateTime now = DateTime.Now;
            ClockText.Text = now.ToString("HH:mm:ss");
            DateText.Text = now.ToString("yyyy年MM月dd日 dddd");
        }

        private async Task LoadStateAsync()
        {
            try
            {
                StorageFile file = await ApplicationData.Current.LocalFolder.GetFileAsync("widget-state.json");
                string json = await FileIO.ReadTextAsync(file);
                if (json == lastState) return;

                JsonObject state = JsonObject.Parse(json);
                ApplyWidgetOpacity(ReadObject(state, "appearance"));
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
                            passwords.Add(new PasswordEntry
                            {
                                DisplayName = GetShortMapName(mapName),
                                Secret = secret
                            });
                        }
                    }
                }

                currentPasswords = passwords;
                PasswordsList.ItemsSource = currentPasswords;
                UpdatePasswordWidths();
                EmptyText.Visibility = passwords.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
                ConnectionText.Text = dailyPasswords == null
                    ? "正在同步"
                    : ReadBoolean(dailyPasswords, "stale", false) ? "缓存数据" : "已同步";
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

        private void ApplyWidgetOpacity(JsonObject appearance)
        {
            double opacity = 72;
            if (appearance != null && appearance.ContainsKey("opacity") && appearance["opacity"].ValueType == JsonValueType.Number)
            {
                opacity = Math.Max(35, Math.Min(95, appearance["opacity"].GetNumber()));
            }
            byte alpha = (byte)Math.Round(opacity * 2.55);
            SurfaceBorder.Background = new SolidColorBrush(Color.FromArgb(alpha, 27, 34, 28));
        }

        private void UpdatePasswordWidths()
        {
            if (currentPasswords.Count == 0 || PasswordsPanel.ActualWidth <= 0) return;

            const double gap = 4;
            double itemWidth = Math.Max(
                40,
                Math.Floor((PasswordsPanel.ActualWidth - gap * (currentPasswords.Count - 1)) / currentPasswords.Count)
            );

            for (int index = 0; index < currentPasswords.Count; index++)
            {
                currentPasswords[index].ItemWidth = itemWidth;
                currentPasswords[index].ItemMargin = new Thickness(
                    0,
                    0,
                    index == currentPasswords.Count - 1 ? 0 : gap,
                    0
                );
            }
        }

        private static string GetShortMapName(string mapName)
        {
            switch (mapName)
            {
                case "零号大坝": return "大坝";
                case "长弓溪谷": return "溪谷";
                case "航天基地": return "航天";
                case "潮汐监狱": return "监狱";
                case "AZ3": return "AZ3";
                default: return mapName;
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

        private sealed class PasswordEntry : INotifyPropertyChanged
        {
            private double itemWidth = 50;
            private Thickness itemMargin = new Thickness(0, 0, 4, 0);

            public string DisplayName { get; set; }
            public string Secret { get; set; }

            public double ItemWidth
            {
                get => itemWidth;
                set
                {
                    if (Math.Abs(itemWidth - value) < 0.1) return;
                    itemWidth = value;
                    OnPropertyChanged();
                }
            }

            public Thickness ItemMargin
            {
                get => itemMargin;
                set
                {
                    if (itemMargin.Equals(value)) return;
                    itemMargin = value;
                    OnPropertyChanged();
                }
            }

            public event PropertyChangedEventHandler PropertyChanged;

            private void OnPropertyChanged([CallerMemberName] string propertyName = null)
            {
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(propertyName));
            }
        }
    }
}

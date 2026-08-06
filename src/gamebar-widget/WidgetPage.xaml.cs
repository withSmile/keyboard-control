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
        private bool appearanceLoaded;
        private double backgroundOpacity = 72;
        private bool autoFont = true;
        private double manualFontSize = 14;
        private Color textColor = Colors.White;

        public WidgetPage()
        {
            InitializeComponent();
            clockTimer.Tick += (sender, args) => UpdateClock();
            stateTimer.Tick += async (sender, args) => await LoadStateAsync();
            PasswordsPanel.SizeChanged += (sender, args) => { UpdatePasswordWidths(); ApplyResponsiveText(); };
            Loaded += OnLoaded;
            Unloaded += OnUnloaded;
        }

        protected override void OnNavigatedTo(NavigationEventArgs e)
        {
            widget = e.Parameter as XboxGameBarWidget;
        }

        private async void OnLoaded(object sender, RoutedEventArgs e)
        {
            LoadAppearanceSettings();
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
            ApplyResponsiveText();
        }

        private void LoadAppearanceSettings()
        {
            var values = ApplicationData.Current.LocalSettings.Values;
            if (values.ContainsKey("WidgetOpacity")) backgroundOpacity = Clamp(Convert.ToDouble(values["WidgetOpacity"]), 20, 95);
            if (values.ContainsKey("WidgetAutoFont")) autoFont = Convert.ToBoolean(values["WidgetAutoFont"]);
            if (values.ContainsKey("WidgetFontSize")) manualFontSize = Clamp(Convert.ToDouble(values["WidgetFontSize"]), 10, 22);
            if (values.ContainsKey("WidgetFontColor")) textColor = ColorFromTag(Convert.ToString(values["WidgetFontColor"]));

            appearanceLoaded = false;
            OpacitySlider.Value = backgroundOpacity;
            AutoFontToggle.IsOn = autoFont;
            FontSizeSlider.Value = manualFontSize;
            FontSizeSlider.IsEnabled = !autoFont;
            FontColorComboBox.SelectedIndex = IndexForColor(textColor);
            appearanceLoaded = true;
            ApplyAppearance();
        }

        private void SaveAppearanceSettings()
        {
            if (!appearanceLoaded) return;
            var values = ApplicationData.Current.LocalSettings.Values;
            values["WidgetOpacity"] = backgroundOpacity;
            values["WidgetAutoFont"] = autoFont;
            values["WidgetFontSize"] = manualFontSize;
            values["WidgetFontColor"] = TagForColor(textColor);
        }

        private void ApplyAppearance()
        {
            byte alpha = (byte)Math.Round(backgroundOpacity * 2.55);
            SurfaceBorder.Background = new SolidColorBrush(Color.FromArgb(alpha, 27, 34, 28));
            OpacityValueText.Text = $"{Math.Round(backgroundOpacity)}%";
            FontSizeSlider.IsEnabled = !autoFont;
            var brush = new SolidColorBrush(textColor);
            ClockText.Foreground = brush;
            FontColorComboBox.Foreground = brush;
            foreach (PasswordEntry entry in currentPasswords) entry.TextBrush = brush;
            ApplyResponsiveText();
        }

        private void ApplyResponsiveText()
        {
            double widthScale = ActualWidth > 0 ? ActualWidth / 330.0 : 1;
            double heightScale = ActualHeight > 0 ? ActualHeight / 82.0 : 1;
            double scale = Math.Max(0.72, Math.Min(1.55, Math.Min(widthScale, heightScale)));
            double secretSize = autoFont ? 13 * scale : manualFontSize;
            ClockText.FontSize = Math.Max(12, 16 * scale);
            DateText.FontSize = Math.Max(7, 7 * scale);
            ConnectionText.FontSize = Math.Max(7, 7 * scale);
            foreach (PasswordEntry entry in currentPasswords)
            {
                entry.SecretFontSize = Math.Max(10, secretSize);
                entry.NameFontSize = Math.Max(7, 8 * scale);
            }
        }

        private void OpenSettings_Click(object sender, RoutedEventArgs e) => ApplyAppearance();

        private void OpacitySlider_ValueChanged(object sender, Windows.UI.Xaml.Controls.Primitives.RangeBaseValueChangedEventArgs e)
        {
            backgroundOpacity = e.NewValue;
            ApplyAppearance();
            SaveAppearanceSettings();
        }

        private void AutoFontToggle_Toggled(object sender, RoutedEventArgs e)
        {
            autoFont = AutoFontToggle.IsOn;
            ApplyAppearance();
            SaveAppearanceSettings();
        }

        private void FontSizeSlider_ValueChanged(object sender, Windows.UI.Xaml.Controls.Primitives.RangeBaseValueChangedEventArgs e)
        {
            manualFontSize = e.NewValue;
            ApplyAppearance();
            SaveAppearanceSettings();
        }

        private void FontColorComboBox_SelectionChanged(object sender, SelectionChangedEventArgs e)
        {
            if (FontColorComboBox.SelectedItem is ComboBoxItem item)
            {
                textColor = ColorFromTag(Convert.ToString(item.Tag));
                ApplyAppearance();
                SaveAppearanceSettings();
            }
        }

        private static double Clamp(double value, double min, double max) => Math.Max(min, Math.Min(max, value));

        private static Color ColorFromTag(string tag)
        {
            switch (tag)
            {
                case "mint": return Color.FromArgb(255, 191, 244, 214);
                case "blue": return Color.FromArgb(255, 190, 225, 255);
                case "yellow": return Color.FromArgb(255, 255, 229, 164);
                case "pink": return Color.FromArgb(255, 255, 202, 220);
                default: return Colors.White;
            }
        }

        private static string TagForColor(Color color)
        {
            if (color.G > 235 && color.R < 220) return "mint";
            if (color.B > 235 && color.R < 220) return "blue";
            if (color.R > 245 && color.G > 210 && color.B < 190) return "yellow";
            if (color.R > 245 && color.B > 190 && color.G < 220) return "pink";
            return "white";
        }

        private static int IndexForColor(Color color)
        {
            switch (TagForColor(color))
            {
                case "mint": return 1;
                case "blue": return 2;
                case "yellow": return 3;
                case "pink": return 4;
                default: return 0;
            }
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
                            passwords.Add(new PasswordEntry
                            {
                                DisplayName = GetShortMapName(mapName),
                                Secret = secret
                            });
                        }
                    }
                }

                currentPasswords = passwords;
                foreach (PasswordEntry entry in currentPasswords) entry.TextBrush = new SolidColorBrush(textColor);
                PasswordsList.ItemsSource = currentPasswords;
                UpdatePasswordWidths();
                ApplyResponsiveText();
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

        private void UpdatePasswordWidths()
        {
            if (currentPasswords.Count == 0 || PasswordsPanel.ActualWidth <= 0) return;

            const double gap = 4;
            double itemWidth = Math.Max(
                46,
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
            private double itemWidth = 54;
            private Thickness itemMargin = new Thickness(0, 0, 4, 0);
            private double secretFontSize = 13;
            private double nameFontSize = 8;
            private SolidColorBrush textBrush = new SolidColorBrush(Colors.White);

            public string DisplayName { get; set; }
            public string Secret { get; set; }
            public double SecretFontSize
            {
                get => secretFontSize;
                set { if (Math.Abs(secretFontSize - value) < 0.1) return; secretFontSize = value; OnPropertyChanged(); }
            }
            public double NameFontSize
            {
                get => nameFontSize;
                set { if (Math.Abs(nameFontSize - value) < 0.1) return; nameFontSize = value; OnPropertyChanged(); }
            }
            public SolidColorBrush TextBrush
            {
                get => textBrush;
                set { textBrush = value; OnPropertyChanged(); }
            }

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

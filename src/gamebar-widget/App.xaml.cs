using Microsoft.Gaming.XboxGameBar;
using Windows.ApplicationModel.Activation;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;

namespace KeyboardControl.GameBarWidget
{
    sealed partial class App : Application
    {
        private XboxGameBarWidget widget;

        public App()
        {
            InitializeComponent();
        }

        protected override void OnActivated(IActivatedEventArgs args)
        {
            if (args.Kind != ActivationKind.Protocol)
            {
                return;
            }

            var protocolArgs = args as IProtocolActivatedEventArgs;
            var widgetArgs = args as XboxGameBarWidgetActivatedEventArgs;
            if (protocolArgs?.Uri?.Scheme != "ms-gamebarwidget" || widgetArgs == null || !widgetArgs.IsLaunchActivation)
            {
                return;
            }

            if (widgetArgs.AppExtensionId != "DailyPassword")
            {
                return;
            }

            var rootFrame = new Frame();
            Window.Current.Content = rootFrame;
            widget = new XboxGameBarWidget(widgetArgs, Window.Current.CoreWindow, rootFrame);
            rootFrame.Navigate(typeof(WidgetPage), widget);
            Window.Current.Activate();
        }
    }
}

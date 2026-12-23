import { Alert, Platform } from 'react-native';

// react-native-web ships Alert.alert as a no-op, so every failure message was invisible in the browser.
// Route it to window.alert / window.confirm so errors (e.g. check-in failures) are actually shown.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  Alert.alert = (title: string, message?: string, buttons?: any[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    if (buttons && buttons.length > 1) {
      const confirmBtn = buttons.find(b => b.style !== 'cancel') || buttons[buttons.length - 1];
      const cancelBtn = buttons.find(b => b.style === 'cancel');
      if (window.confirm(text)) confirmBtn?.onPress?.();
      else cancelBtn?.onPress?.();
    } else {
      window.alert(text);
      buttons?.[0]?.onPress?.();
    }
  };
}

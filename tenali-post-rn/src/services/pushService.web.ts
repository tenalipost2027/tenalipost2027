// The web preview uses the live in-app inbox. Native Android notification
// modules must never be imported into the browser bundle.
export const PushService = {
  async register(_requestPermission = false): Promise<string> { return 'Announcements appear in your in-app inbox. Android device notifications require the updated APK and Firebase setup.'; },
  async unregister(): Promise<void> {},
  async listen(_onOpen: () => void): Promise<() => void> { return () => {}; },
};

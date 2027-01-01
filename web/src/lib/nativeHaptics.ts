import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { useNativeHaptics } from './diner/haptics';

// Only loaded by a Capacitor host. A native event replaces web vibration.
if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics')) {
	useNativeHaptics((kind) => {
		if (kind === 'success' || kind === 'match') {
			return Haptics.notification({ type: NotificationType.Success });
		}
		return Haptics.impact({ style: kind === 'step' ? ImpactStyle.Light : ImpactStyle.Medium });
	});
}

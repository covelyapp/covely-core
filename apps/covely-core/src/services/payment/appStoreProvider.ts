import { PaymentProvider } from './paymentProvider';
export class AppStoreProvider implements PaymentProvider {
  async purchase(_email: string) { throw new Error('Premium purchases are disabled in the open-source version.'); }
  async syncLicense() {}
  getButtonStyle() { return { label: 'Upgrade to Pro' }; }
}

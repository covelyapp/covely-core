export interface PaymentProvider {
  purchase(email: string): Promise<string | void>;
  syncLicense(): Promise<void>;
  getButtonStyle(): { label: string; icon?: string };
}

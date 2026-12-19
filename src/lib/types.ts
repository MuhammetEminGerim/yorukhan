export type PaymentMethod = "cash" | "transfer" | "visa" | "offset";
export type PurchasePaymentMethod = "cash" | "transfer" | "visa";
export type CostKind = "vetCost" | "foodCost" | "strawCost" | "otherCost";
export type ProcessingStatus = "bekliyor" | "hazirlaniyor" | "kesimde" | "kesildi";
export type CustomerStatus = "paid" | "partial" | "unpaid" | "lead";
export type PurchasePayStatus = "paid" | "partial" | "credit";
export type AnimalSex = "erkek" | "disi" | "karisik";
export type TVLayout = "hero" | "kanban" | "liste";
export type MemberRole = "Yönetici" | "Ekip Üyesi";

export interface AmountEntry {
  id?: string;
  amount: number;
  description: string;
  createdAt: number;
}

export interface PurchasePayment {
  id?: string;
  amount: number;
  method: PurchasePaymentMethod;
  date: string;
  note: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
}

export interface Purchase {
  id: string;
  date: string;
  supplierId: string;
  animalNumbers: string[];
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PurchasePayStatus;
  dueDate: string;
  note: string;
  payments?: PurchasePayment[];
}

export interface Animal {
  id: string;
  purchaseId?: string | null;
  animalNumber: string;
  isSmallBreed: boolean;
  sex: AnimalSex;
  breed: string;
  group: string;
  weight: number;
  purchasePrice: number;
  purchaseNote: string;
  salePrice: number;
  isJointOwned: boolean;
  shareCount: number;
  partnerCount: number;
  isSold: boolean;
  isClosed: boolean;
  isOffsetFlag: boolean;
  ekipBasiCustomerId: string | null;
  processingStatus: ProcessingStatus;
  queueIndex: number | null;
  vetCost: AmountEntry[];
  foodCost: AmountEntry[];
  strawCost: AmountEntry[];
  otherCost: AmountEntry[];
  createdAt: number;
}

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  purchasedAnimalNumber: string | null;
  purchasedShareCount: number;
  shareNumbers: number[];
  paymentsAndMethods: Record<PaymentMethod, AmountEntry[]>;
  createdAt: number;
}

export interface SMSTemplate {
  id: string;
  name: string;
  text: string;
}

export interface SMSHistoryEntry {
  id: string;
  at: number;
  recipients: number;
  credits: number;
  templateText: string;
  preview: string;
}

export interface TeamMember {
  id: string;
  contact: string;
  role: MemberRole;
  status: string;
}

export interface BusinessInfo {
  id?: string;
  name: string;
  code: string;
  phone: string;
  taxNo: string;
  city: string;
  district: string;
  address: string;
  tvCode: string;
  kurbanDate: string;
  smsBalance: number;
}

export interface QueueSettings {
  startTime: string;
  minutesPerAnimal: number;
}

export interface WorkspaceData {
  business: BusinessInfo;
  groups: string[];
  suppliers: Supplier[];
  purchases: Purchase[];
  animals: Animal[];
  customers: Customer[];
  smsTemplates: SMSTemplate[];
  smsHistory: SMSHistoryEntry[];
  team: TeamMember[];
  queueSettings: QueueSettings;
}

export interface AppState extends WorkspaceData {
  profile: { firstName: string; lastName: string; email: string };
  queueView: "grid" | "list" | "kanban";
  queueShowSide: boolean;
  siramatik: { layout: TVLayout; theme: "dark" | "light" };
  businesses: { id: string; name: string }[];
  activeBusinessId: string;
  workspaces: Record<string, WorkspaceData>;
}

import fs from 'fs';
import path from 'path';
import {
  User, Customer, Vendor, Warehouse, Product, InventoryRecord,
  StockMovement, Lead, Enquiry, Quotation, SalesOrder, StockAllocation,
  PurchaseIndent, PurchaseOrder, GoodsReceipt, Dispatch, OrderExecution,
  SalesInvoice, Payment, ApprovalWorkflowRule, ApprovalRequest,
  ActivityLog, NotificationItem, SystemSettings, CustomerLedgerEntry
} from '../types';

export class DatabaseStore {
  users: User[] = [];
  customers: Customer[] = [];
  vendors: Vendor[] = [];
  warehouses: Warehouse[] = [];
  products: Product[] = [];
  inventory: InventoryRecord[] = [];
  stockMovements: StockMovement[] = [];
  stockAllocations: StockAllocation[] = [];
  leads: Lead[] = [];
  enquiries: Enquiry[] = [];
  quotations: Quotation[] = [];
  salesOrders: SalesOrder[] = [];
  purchaseIndents: PurchaseIndent[] = [];
  purchaseOrders: PurchaseOrder[] = [];
  goodsReceipts: GoodsReceipt[] = [];
  dispatches: Dispatch[] = [];
  orderExecutions: OrderExecution[] = [];
  salesInvoices: SalesInvoice[] = [];
  payments: Payment[] = [];
  customerLedgers: CustomerLedgerEntry[] = [];
  approvalRules: ApprovalWorkflowRule[] = [];
  approvalRequests: ApprovalRequest[] = [];
  activityLogs: ActivityLog[] = [];
  notifications: NotificationItem[] = [];
  settings: SystemSettings = {
    invoiceTrigger: 'ON_EXECUTION',
    allocationStrategy: 'FIFO',
    autoStockCheckOnApproval: true,
    autoIndentOnShortage: true,
    autoAllocateOnGRN: true,
    allowPartialDispatch: true,
  };

  private counters: Record<string, number> = {
    LD: 100,
    ENQ: 200,
    QT: 300,
    SO: 400,
    IND: 500,
    PO: 600,
    GRN: 700,
    DSP: 800,
    EX: 900,
    INV: 1000,
    PAY: 1100,
  };

  private dbFilePath: string;

  constructor() {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
      } catch (e) {
        console.error('Failed to create data dir', e);
      }
    }
    this.dbFilePath = path.join(dataDir, 'erp_database.json');
    this.init();
  }

  init() {
    if (fs.existsSync(this.dbFilePath)) {
      try {
        const raw = fs.readFileSync(this.dbFilePath, 'utf-8');
        const data = JSON.parse(raw);
        this.users = data.users || [];
        this.customers = data.customers || [];
        this.vendors = data.vendors || [];
        this.warehouses = data.warehouses || [];
        this.products = data.products || [];
        this.inventory = data.inventory || [];
        this.stockMovements = data.stockMovements || [];
        this.stockAllocations = data.stockAllocations || [];
        this.leads = data.leads || [];
        this.enquiries = data.enquiries || [];
        this.quotations = data.quotations || [];
        this.salesOrders = data.salesOrders || [];
        this.purchaseIndents = data.purchaseIndents || [];
        this.purchaseOrders = data.purchaseOrders || [];
        this.goodsReceipts = data.goodsReceipts || [];
        this.dispatches = data.dispatches || [];
        this.orderExecutions = data.orderExecutions || [];
        this.salesInvoices = data.salesInvoices || [];
        this.payments = data.payments || [];
        this.customerLedgers = data.customerLedgers || [];
        this.approvalRules = data.approvalRules || [];
        this.approvalRequests = data.approvalRequests || [];
        this.activityLogs = data.activityLogs || [];
        this.notifications = data.notifications || [];
        this.settings = data.settings || this.settings;
        this.counters = data.counters || this.counters;
        console.log(`💾 Loaded persistent ERP database from ${this.dbFilePath} (${this.leads.length} leads, ${this.quotations.length} quotes, ${this.salesOrders.length} orders)`);
      } catch (err) {
        console.error('Failed to parse database file, re-seeding:', err);
        this.seedInitialData();
        this.save();
      }
    } else {
      this.seedInitialData();
      this.save();
    }
  }

  save() {
    try {
      const data = {
        users: this.users,
        customers: this.customers,
        vendors: this.vendors,
        warehouses: this.warehouses,
        products: this.products,
        inventory: this.inventory,
        stockMovements: this.stockMovements,
        stockAllocations: this.stockAllocations,
        leads: this.leads,
        enquiries: this.enquiries,
        quotations: this.quotations,
        salesOrders: this.salesOrders,
        purchaseIndents: this.purchaseIndents,
        purchaseOrders: this.purchaseOrders,
        goodsReceipts: this.goodsReceipts,
        dispatches: this.dispatches,
        orderExecutions: this.orderExecutions,
        salesInvoices: this.salesInvoices,
        payments: this.payments,
        customerLedgers: this.customerLedgers,
        approvalRules: this.approvalRules,
        approvalRequests: this.approvalRequests,
        activityLogs: this.activityLogs,
        notifications: this.notifications,
        settings: this.settings,
        counters: this.counters,
      };
      fs.writeFileSync(this.dbFilePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to write database file', err);
    }
  }

  generateCode(prefix: keyof typeof this.counters): string {
    this.counters[prefix] = (this.counters[prefix] || 100) + 1;
    const year = new Date().getFullYear();
    const num = String(this.counters[prefix]).padStart(4, '0');
    this.save();
    return `${prefix}-${year}-${num}`;
  }

  logActivity(
    entityType: ActivityLog['entityType'],
    entityId: string,
    userId: string,
    action: string,
    oldValues?: any,
    newValues?: any,
    notes?: string
  ) {
    const log: ActivityLog = {
      id: `act-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      entityType,
      entityId,
      userId,
      action,
      oldValues,
      newValues,
      notes,
    };
    this.activityLogs.unshift(log);
    this.save();
    return log;
  }

  sendNotification(userId: string, title: string, message: string, linkUrl?: string) {
    const notif: NotificationItem = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      title,
      message,
      linkUrl,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.notifications.unshift(notif);
    this.save();
    return notif;
  }

  seedInitialData() {
    // 1. Users
    this.users = [
      { id: 'usr-1', name: 'Alex Harrison', email: 'alex.admin@erp.local', role: 'SUPER_ADMIN', department: 'Executive' },
      { id: 'usr-2', name: 'Rohan Sharma', email: 'rohan.sales@erp.local', role: 'SALES_EXEC', department: 'Sales' },
      { id: 'usr-3', name: 'Priya Mehta', email: 'priya.mgr@erp.local', role: 'SALES_MGR', department: 'Sales Management' },
      { id: 'usr-4', name: 'Vikram Joshi', email: 'vikram.inventory@erp.local', role: 'INVENTORY_MGR', department: 'Inventory Control' },
      { id: 'usr-5', name: 'Sanjay Rao', email: 'sanjay.wh@erp.local', role: 'WAREHOUSE_MGR', department: 'Warehouse Operations' },
      { id: 'usr-6', name: 'Neha Gupta', email: 'neha.purchase@erp.local', role: 'PURCHASE_MGR', department: 'Procurement' },
      { id: 'usr-7', name: 'Ananya Verma', email: 'ananya.finance@erp.local', role: 'FINANCE', department: 'Finance & Accounts' },
      { id: 'usr-8', name: 'David Miller', email: 'david.approver@erp.local', role: 'APPROVER', department: 'Operations Committee' },
    ];

    // 2. Customers
    this.customers = [
      {
        id: 'cust-1',
        name: 'Rajesh Nair',
        companyName: 'Apex Tech Enterprises Ltd',
        email: 'rajesh@apextech.com',
        phone: '+91 98201 12345',
        taxNumber: '27AABCA1234F1Z8',
        creditLimit: 5000000,
        creditDays: 45,
        billingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        shippingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        tier: 'ENTERPRISE',
        createdAt: '2026-01-15T09:00:00Z',
      },
      {
        id: 'cust-2',
        name: 'Sunil Kapoor',
        companyName: 'Nova ElectroTech Pvt Ltd',
        email: 'sunil@novaelectro.in',
        phone: '+91 98110 56789',
        taxNumber: '07AABCN9876C1Z2',
        creditLimit: 2500000,
        creditDays: 30,
        billingAddress: 'B-14, Okhla Industrial Area Phase II, New Delhi 110020',
        shippingAddress: 'B-14, Okhla Industrial Area Phase II, New Delhi 110020',
        tier: 'GOLD',
        createdAt: '2026-02-01T10:30:00Z',
      },
      {
        id: 'cust-3',
        name: 'Meera Deshmukh',
        companyName: 'Bharat IT Solutions & Services',
        email: 'meera@bharatit.com',
        phone: '+91 94220 87654',
        taxNumber: '29AABCB4567D1Z5',
        creditLimit: 1500000,
        creditDays: 30,
        billingAddress: 'Peenya Industrial Estate, Bengaluru, Karnataka 560058',
        shippingAddress: 'Peenya Industrial Estate, Bengaluru, Karnataka 560058',
        tier: 'SILVER',
        createdAt: '2026-02-10T14:00:00Z',
      }
    ];

    // 3. Vendors
    this.vendors = [
      {
        id: 'ven-1',
        name: 'Kavita Menon',
        companyName: 'Apple & Premium Tech Distributors',
        email: 'sales@applepremium.in',
        phone: '+91 98450 11223',
        taxNumber: '33AABCP8899K1Z4',
        paymentTerms: 'NET_30',
        leadTimeDays: 3,
        performanceRating: 4.9,
        address: 'Bandra Kurla Complex, Mumbai 400051',
        categories: ['Mobiles', 'Laptops', 'Headphones'],
        createdAt: '2026-01-10T08:00:00Z',
      },
      {
        id: 'ven-2',
        name: 'Amit Agarwal',
        companyName: 'Galaxy Electronics Supply Corp',
        email: 'orders@galaxysupply.com',
        phone: '+91 97170 33445',
        taxNumber: '24AABCD3322E1Z1',
        paymentTerms: 'NET_45',
        leadTimeDays: 4,
        performanceRating: 4.7,
        address: 'Nehru Place IT Hub, New Delhi 110019',
        categories: ['Mobiles', 'Laptops', 'Power Banks'],
        createdAt: '2026-01-12T11:00:00Z',
      },
      {
        id: 'ven-3',
        name: 'Deepak Saxena',
        companyName: 'Audio & Accessories Direct Ltd',
        email: 'supply@audiodirect.in',
        phone: '+91 99300 99887',
        taxNumber: '27AABCS7766M1Z9',
        paymentTerms: 'NET_60',
        leadTimeDays: 5,
        performanceRating: 4.8,
        address: 'MG Road Commercial Zone, Bengaluru 560001',
        categories: ['Headphones', 'Power Banks'],
        createdAt: '2026-01-05T10:00:00Z',
      }
    ];

    // 4. Warehouses
    this.warehouses = [
      {
        id: 'wh-1',
        code: 'WH-MUM',
        name: 'Central Warehouse - Mumbai Hub',
        location: 'Bhiwandi Logistics Park, Mumbai',
        address: 'Bldg A3, Mumbai Logistics Park, Bhiwandi 421302',
        managerId: 'usr-5',
        status: 'ACTIVE',
      },
      {
        id: 'wh-2',
        code: 'WH-DEL',
        name: 'North Depot - Delhi NCR',
        location: 'Kundli Industrial Zone, Haryana',
        address: 'Plot 88, Sector 57, Kundli 131028',
        managerId: 'usr-5',
        status: 'ACTIVE',
      },
      {
        id: 'wh-3',
        code: 'WH-BLR',
        name: 'South Hub - Bengaluru',
        location: 'Hoskote Logistics Hub, Bengaluru',
        address: 'Sy No 44, Hoskote Industrial Area 562114',
        managerId: 'usr-5',
        status: 'ACTIVE',
      }
    ];

    // 5. Sample 20 Realistic Consumer Tech & Electronics Products (5 Mobiles, 5 Laptops, 5 Headphones, 5 Power Banks)
    this.products = [
      // 5 MOBILES
      {
        id: 'prd-mob-1',
        sku: 'PRD-MOB-IP16PM',
        name: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
        category: 'Mobiles',
        uom: 'NOS',
        description: 'Titanium design with A18 Pro chip, 48MP Fusion Camera, Camera Control button, and Super Retina XDR display.',
        standardPrice: 144900,
        costPrice: 121000,
        taxRate: 18,
        reorderLevel: 10,
        minStock: 5,
        maxStock: 100,
        defaultVendorId: 'ven-1',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-mob-2',
        sku: 'PRD-MOB-S24U',
        name: 'Samsung Galaxy S24 Ultra 512GB Titanium Gray',
        category: 'Mobiles',
        uom: 'NOS',
        description: 'Snapdragon 8 Gen 3 for Galaxy, Galaxy AI suite, 200MP Quad Telephoto Camera with embedded S-Pen stylus.',
        standardPrice: 139999,
        costPrice: 115000,
        taxRate: 18,
        reorderLevel: 8,
        minStock: 4,
        maxStock: 80,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-mob-3',
        sku: 'PRD-MOB-P9PRO',
        name: 'Google Pixel 9 Pro XL 256GB Hazel',
        category: 'Mobiles',
        uom: 'NOS',
        description: 'Google Tensor G4 with 16GB RAM, Super Actua display, Gemini Nano AI, and Pro Triple Camera System.',
        standardPrice: 124999,
        costPrice: 102000,
        taxRate: 18,
        reorderLevel: 6,
        minStock: 3,
        maxStock: 60,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-2',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-mob-4',
        sku: 'PRD-MOB-OP12',
        name: 'OnePlus 12 5G 16GB RAM 512GB Silky Black',
        category: 'Mobiles',
        uom: 'NOS',
        description: 'Snapdragon 8 Gen 3, 4th Gen Hasselblad Camera System, 5400mAh battery with 100W SUPERVOOC charging.',
        standardPrice: 69999,
        costPrice: 58000,
        taxRate: 18,
        reorderLevel: 15,
        minStock: 5,
        maxStock: 120,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-mob-5',
        sku: 'PRD-MOB-XI14U',
        name: 'Xiaomi 14 Ultra Leica Summilux Optics 512GB',
        category: 'Mobiles',
        uom: 'NOS',
        description: 'Quad 50MP Leica camera system with 1-inch variable aperture main sensor and Snapdragon 8 Gen 3.',
        standardPrice: 99999,
        costPrice: 82000,
        taxRate: 18,
        reorderLevel: 5,
        minStock: 2,
        maxStock: 50,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-3',
        createdAt: '2026-01-01T00:00:00Z',
      },

      // 5 LAPTOPS
      {
        id: 'prd-lap-1',
        sku: 'PRD-LAP-MBP16',
        name: 'Apple MacBook Pro 16" M3 Max 36GB RAM 1TB SSD',
        category: 'Laptops',
        uom: 'NOS',
        description: 'Space Black, 16-core CPU, 40-core GPU, Liquid Retina XDR display, up to 22 hours battery life.',
        standardPrice: 349900,
        costPrice: 295000,
        taxRate: 18,
        reorderLevel: 5,
        minStock: 2,
        maxStock: 40,
        defaultVendorId: 'ven-1',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-lap-2',
        sku: 'PRD-LAP-XPS15',
        name: 'Dell XPS 15 9530 OLED 3.5K Touch Core i9 RTX 4070',
        category: 'Laptops',
        uom: 'NOS',
        description: '13th Gen Intel Core i9-13900H, 32GB DDR5, 1TB NVMe, NVIDIA RTX 4070 8GB GDDR6, CNC Aluminum body.',
        standardPrice: 265000,
        costPrice: 220000,
        taxRate: 18,
        reorderLevel: 6,
        minStock: 2,
        maxStock: 50,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-lap-3',
        sku: 'PRD-LAP-X1CARB',
        name: 'Lenovo ThinkPad X1 Carbon Gen 12 Intel Ultra 7',
        category: 'Laptops',
        uom: 'NOS',
        description: 'Ultralight business laptop with Intel Core Ultra 7 155H, 32GB LPDDR5X, 1TB SSD, 2.8K OLED 120Hz display.',
        standardPrice: 220000,
        costPrice: 185000,
        taxRate: 18,
        reorderLevel: 8,
        minStock: 3,
        maxStock: 60,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-2',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-lap-4',
        sku: 'PRD-LAP-ROG16',
        name: 'ASUS ROG Zephyrus G16 OLED Core Ultra 9 RTX 4080',
        category: 'Laptops',
        uom: 'NOS',
        description: 'Slim AI gaming laptop with ROG Nebula 2.5K 240Hz OLED display, Intel Ultra 9 185H, 32GB RAM, 2TB SSD.',
        standardPrice: 245000,
        costPrice: 205000,
        taxRate: 18,
        reorderLevel: 5,
        minStock: 2,
        maxStock: 40,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-3',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-lap-5',
        sku: 'PRD-LAP-SPEC14',
        name: 'HP Spectre x360 14 2-in-1 OLED Touch Intel Ultra 7',
        category: 'Laptops',
        uom: 'NOS',
        description: 'Intel Core Ultra 7 155H, 32GB RAM, 1TB PCIe 4.0 SSD, 2.8K OLED touchscreen with HP Rechargeable Tilt Pen.',
        standardPrice: 169999,
        costPrice: 140000,
        taxRate: 18,
        reorderLevel: 8,
        minStock: 3,
        maxStock: 50,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },

      // 5 HEADPHONES
      {
        id: 'prd-aud-1',
        sku: 'PRD-AUD-XM5',
        name: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
        category: 'Headphones',
        uom: 'NOS',
        description: 'Industry-leading noise cancellation with two processors and 8 microphones, 30 hours battery, LDAC Hi-Res audio.',
        standardPrice: 29990,
        costPrice: 23500,
        taxRate: 18,
        reorderLevel: 15,
        minStock: 5,
        maxStock: 150,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-aud-2',
        sku: 'PRD-AUD-BOSEQC',
        name: 'Bose QuietComfort Ultra Wireless Noise Cancelling',
        category: 'Headphones',
        uom: 'NOS',
        description: 'Spatial audio with Bose Immersive Audio, CustomTune technology, world-class noise cancellation and up to 24 hours battery.',
        standardPrice: 35900,
        costPrice: 28500,
        taxRate: 18,
        reorderLevel: 12,
        minStock: 4,
        maxStock: 100,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-2',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-aud-3',
        sku: 'PRD-AUD-AIRMAX',
        name: 'Apple AirPods Max Over-Ear Headphones Space Gray',
        category: 'Headphones',
        uom: 'NOS',
        description: 'Apple-designed dynamic driver, Active Noise Cancellation with Transparency mode, Personalized Spatial Audio.',
        standardPrice: 59900,
        costPrice: 49000,
        taxRate: 18,
        reorderLevel: 10,
        minStock: 3,
        maxStock: 80,
        defaultVendorId: 'ven-1',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-aud-4',
        sku: 'PRD-AUD-MOM4',
        name: 'Sennheiser Momentum 4 Wireless 60-Hour Battery',
        category: 'Headphones',
        uom: 'NOS',
        description: 'Audiophile-inspired 42mm transducer system, Adaptive Noise Cancellation, 60 hours playback and crystal-clear calls.',
        standardPrice: 34990,
        costPrice: 27000,
        taxRate: 18,
        reorderLevel: 12,
        minStock: 4,
        maxStock: 100,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-3',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-aud-5',
        sku: 'PRD-AUD-JBLT1',
        name: 'JBL Tour One M2 True Adaptive Noise Cancelling',
        category: 'Headphones',
        uom: 'NOS',
        description: 'Hi-Res certified audio with JBL Spatial Sound, 4-mic crystal clear call technology, and 50 hours playtime.',
        standardPrice: 19999,
        costPrice: 15000,
        taxRate: 18,
        reorderLevel: 20,
        minStock: 6,
        maxStock: 150,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },

      // 5 POWER BANKS
      {
        id: 'prd-pwr-1',
        sku: 'PRD-PWR-ANK737',
        name: 'Anker 737 Power Bank (PowerCore 24K) 140W Output',
        category: 'Power Banks',
        uom: 'NOS',
        description: '24,000mAh 3-Port portable charger with smart digital display, 140W fast charging for laptops, phones and tablets.',
        standardPrice: 14999,
        costPrice: 11200,
        taxRate: 18,
        reorderLevel: 25,
        minStock: 8,
        maxStock: 200,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-pwr-2',
        sku: 'PRD-PWR-MI50W',
        name: 'Xiaomi 50W HyperCharge Power Bank 20000mAh',
        category: 'Power Banks',
        uom: 'NOS',
        description: '50W MAX super flash charging, charges laptops via Type-C, Triple output ports with multi-layer circuit protection.',
        standardPrice: 3999,
        costPrice: 2900,
        taxRate: 18,
        reorderLevel: 30,
        minStock: 10,
        maxStock: 300,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-pwr-3',
        sku: 'PRD-PWR-BELK20',
        name: 'Belkin BoostCharge Pro 20,000mAh 65W PD Fast Charger',
        category: 'Power Banks',
        uom: 'NOS',
        description: 'USB-C Power Delivery 65W fast charge, aircraft travel compliant, LED battery status indicator with 2-year warranty.',
        standardPrice: 7999,
        costPrice: 5800,
        taxRate: 18,
        reorderLevel: 20,
        minStock: 5,
        maxStock: 180,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-2',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-pwr-4',
        sku: 'PRD-PWR-UGR100',
        name: 'UGREEN Nexode 100W 20,000mAh Fast Charging Portable',
        category: 'Power Banks',
        uom: 'NOS',
        description: '100W single port high-power output with TFT smart display, 3-way multi-device fast charge with temperature guard.',
        standardPrice: 8499,
        costPrice: 6200,
        taxRate: 18,
        reorderLevel: 20,
        minStock: 6,
        maxStock: 160,
        defaultVendorId: 'ven-3',
        defaultWarehouseId: 'wh-3',
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'prd-pwr-5',
        sku: 'PRD-PWR-AMB20K',
        name: 'Ambrane PowerLit XL 20000mAh 65W Metallic Power Bank',
        category: 'Power Banks',
        uom: 'NOS',
        description: '65W fast charging Power Delivery output, premium aluminum metallic alloy body, Type-C input/output with smart IC.',
        standardPrice: 3499,
        costPrice: 2400,
        taxRate: 18,
        reorderLevel: 40,
        minStock: 12,
        maxStock: 400,
        defaultVendorId: 'ven-2',
        defaultWarehouseId: 'wh-1',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    // 6. Multi-Warehouse Stock Records for all 20 Products
    this.inventory = [];
    this.products.forEach(p => {
      // Seed stock across 3 warehouses
      this.inventory.push({
        id: `inv-${p.id}-wh1`,
        productId: p.id,
        warehouseId: 'wh-1',
        physicalStock: Math.floor(Math.random() * 40) + 15,
        reservedStock: Math.floor(Math.random() * 3),
        allocatedStock: Math.floor(Math.random() * 5),
        updatedAt: new Date().toISOString(),
      });

      this.inventory.push({
        id: `inv-${p.id}-wh2`,
        productId: p.id,
        warehouseId: 'wh-2',
        physicalStock: Math.floor(Math.random() * 25) + 5,
        reservedStock: 0,
        allocatedStock: Math.floor(Math.random() * 2),
        updatedAt: new Date().toISOString(),
      });

      this.inventory.push({
        id: `inv-${p.id}-wh3`,
        productId: p.id,
        warehouseId: 'wh-3',
        physicalStock: Math.floor(Math.random() * 20) + 5,
        reservedStock: 0,
        allocatedStock: 0,
        updatedAt: new Date().toISOString(),
      });
    });

    // 7. Approval Rules
    this.approvalRules = [
      {
        id: 'rule-1',
        documentType: 'QUOTATION',
        name: 'Manager Approval for High Discount (> 10%)',
        minAmount: 0,
        maxDiscountPercentage: 10,
        requiredRole: 'SALES_MGR',
        stepOrder: 1,
        isActive: true,
      },
      {
        id: 'rule-2',
        documentType: 'QUOTATION',
        name: 'Executive Approval for Orders > ₹5,00,000',
        minAmount: 500000,
        maxDiscountPercentage: 100,
        requiredRole: 'APPROVER',
        stepOrder: 2,
        isActive: true,
      },
      {
        id: 'rule-3',
        documentType: 'PURCHASE_ORDER',
        name: 'Purchase Order Approval above ₹2,00,000',
        minAmount: 200000,
        maxDiscountPercentage: 100,
        requiredRole: 'APPROVER',
        stepOrder: 1,
        isActive: true,
      }
    ];

    // 8. Sample Leads
    this.leads = [
      {
        id: 'ld-1',
        leadCode: 'LD-2026-0001',
        companyName: 'Titan Enterprise Tech Ltd',
        contactPerson: 'Karan Malhotra',
        phone: '+91 98221 44556',
        email: 'karan.m@titanenterprise.com',
        address: 'Bhosari MIDC, Pune 411026',
        leadSource: 'Trade Show',
        assignedUserId: 'usr-2',
        requirementSummary: 'Requires 20 units MacBook Pro 16" and 30 units iPhone 16 Pro Max for executive engineering staff rollout.',
        expectedValue: 11000000,
        status: 'QUALIFIED',
        createdAt: '2026-02-18T10:00:00Z',
        updatedAt: '2026-02-19T11:30:00Z',
      },
      {
        id: 'ld-2',
        leadCode: 'LD-2026-0002',
        companyName: 'Godrej Infotech Systems',
        contactPerson: 'Ravi Teja',
        phone: '+91 97331 99887',
        email: 'ravi.teja@godrejinfotech.in',
        address: 'Vikhroli West, Mumbai 400079',
        leadSource: 'Website Inbound',
        assignedUserId: 'usr-2',
        requirementSummary: 'Inquiry for 15 units Dell XPS 15, 25 Sony XM5 Headphones, and 50 Anker 737 Power Banks.',
        expectedValue: 5400000,
        status: 'CONTACTED',
        createdAt: '2026-02-25T14:20:00Z',
        updatedAt: '2026-02-26T09:00:00Z',
      },
      {
        id: 'ld-3',
        leadCode: 'LD-2026-0003',
        companyName: 'Larsen Tech Hub',
        contactPerson: 'Harish Shankar',
        phone: '+91 99401 22334',
        email: 'harish@larsentech.com',
        address: 'Powai, Mumbai 400076',
        leadSource: 'Referral',
        assignedUserId: 'usr-2',
        requirementSummary: 'High-end developer workstations requiring 10 ThinkPad X1 Carbon and 10 Galaxy S24 Ultra devices.',
        expectedValue: 3600000,
        status: 'NEW',
        createdAt: '2026-02-28T09:15:00Z',
        updatedAt: '2026-02-28T09:15:00Z',
      }
    ];

    // 9. Sample Enquiries
    this.enquiries = [
      {
        id: 'enq-1',
        enquiryCode: 'ENQ-2026-0001',
        customerId: 'cust-1',
        customerName: 'Apex Tech Enterprises Ltd',
        leadId: 'ld-1',
        assignedUserId: 'usr-2',
        enquiryDate: '2026-02-20',
        requiredDeliveryDate: '2026-03-25',
        status: 'CONVERTED',
        remarks: 'Priority executive order for technical leadership team.',
        items: [
          {
            id: 'enq-item-1',
            productId: 'prd-lap-1',
            productName: 'Apple MacBook Pro 16" M3 Max 36GB RAM 1TB SSD',
            customDescription: 'Space Black M3 Max 36GB RAM',
            specifications: 'Liquid Retina XDR, Indian keyboard layout',
            quantity: 5,
            unit: 'NOS',
            targetWarehouseId: 'wh-1',
          },
          {
            id: 'enq-item-2',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            customDescription: 'Desert Titanium 256GB',
            specifications: 'Factory unlocked, AppleCare+ ready',
            quantity: 10,
            unit: 'NOS',
            targetWarehouseId: 'wh-1',
          }
        ],
        createdAt: '2026-02-20T10:30:00Z',
      }
    ];

    // 10. Sample Quotations
    this.quotations = [
      {
        id: 'qt-1',
        quotationCode: 'QT-2026-0001',
        versionNumber: 1,
        isActiveVersion: false,
        customerId: 'cust-1',
        customerName: 'Apex Tech Enterprises Ltd',
        customerEmail: 'rajesh@apextech.com',
        customerPhone: '+91 98201 12345',
        customerAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        enquiryId: 'enq-1',
        createdByUserId: 'usr-2',
        quotationDate: '2026-02-21',
        validityDate: '2026-03-23',
        subtotal: 3198500,
        discountTotal: 0,
        taxTotal: 575730,
        grandTotal: 3774230,
        paymentTerms: '30_DAYS_NET',
        deliveryTerms: 'FOR_DESTINATION',
        warrantyTerms: '1 Year Apple Official Warranty with Onsite Support',
        commercialStatus: 'SUPERSEDED_REVISED',
        approvalStatus: 'NOT_REQUIRED',
        revisionNote: 'Original list price quotation without corporate enterprise discount.',
        items: [
          {
            id: 'qt-item-1',
            productId: 'prd-lap-1',
            productName: 'Apple MacBook Pro 16" M3 Max 36GB RAM 1TB SSD',
            sku: 'PRD-LAP-MBP16',
            description: 'Apple MacBook Pro 16" M3 Max Space Black',
            quantity: 5,
            unitPrice: 349900,
            discountPercentage: 0,
            discountAmount: 0,
            taxRate: 18,
            taxAmount: 314910,
            lineTotal: 2064410,
          },
          {
            id: 'qt-item-2',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            sku: 'PRD-MOB-IP16PM',
            description: 'Apple iPhone 16 Pro Max 256GB',
            quantity: 10,
            unitPrice: 144900,
            discountPercentage: 0,
            discountAmount: 0,
            taxRate: 18,
            taxAmount: 260820,
            lineTotal: 1709820,
          }
        ],
        createdAt: '2026-02-21T11:00:00Z',
      },
      {
        id: 'qt-2',
        quotationCode: 'QT-2026-0001',
        versionNumber: 2,
        isActiveVersion: true,
        customerId: 'cust-1',
        customerName: 'Apex Tech Enterprises Ltd',
        customerEmail: 'rajesh@apextech.com',
        customerPhone: '+91 98201 12345',
        customerAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        enquiryId: 'enq-1',
        createdByUserId: 'usr-2',
        quotationDate: '2026-02-22',
        validityDate: '2026-03-24',
        subtotal: 3038575,
        discountTotal: 159925,
        taxTotal: 546943.5,
        grandTotal: 3585518.5,
        paymentTerms: '30_DAYS_NET',
        deliveryTerms: 'FOR_DESTINATION',
        warrantyTerms: '1 Year Apple Official Warranty + Priority Enterprise Replacement',
        commercialStatus: 'ACCEPTED',
        approvalStatus: 'APPROVED',
        revisionNote: '5% enterprise bulk discount applied after manager review.',
        items: [
          {
            id: 'qt-item-3',
            productId: 'prd-lap-1',
            productName: 'Apple MacBook Pro 16" M3 Max 36GB RAM 1TB SSD',
            sku: 'PRD-LAP-MBP16',
            description: 'Apple MacBook Pro 16" M3 Max Space Black',
            quantity: 5,
            unitPrice: 349900,
            discountPercentage: 5,
            discountAmount: 87475,
            taxRate: 18,
            taxAmount: 299164.5,
            lineTotal: 1961189.5,
          },
          {
            id: 'qt-item-4',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            sku: 'PRD-MOB-IP16PM',
            description: 'Apple iPhone 16 Pro Max 256GB',
            quantity: 10,
            unitPrice: 144900,
            discountPercentage: 5,
            discountAmount: 72450,
            taxRate: 18,
            taxAmount: 247779,
            lineTotal: 1624329,
          }
        ],
        createdAt: '2026-02-22T14:00:00Z',
      }
    ];

    // 11. Sample Active Sales Order
    this.salesOrders = [
      {
        id: 'so-1',
        orderCode: 'SO-2026-0001',
        customerId: 'cust-1',
        customerName: 'Apex Tech Enterprises Ltd',
        quotationId: 'qt-2',
        createdByUserId: 'usr-2',
        orderDate: '2026-02-23',
        expectedDeliveryDate: '2026-03-25',
        billingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        shippingAddress: 'Plot 42, MIDC Andheri East, Mumbai, Maharashtra 400093',
        subtotal: 3038575,
        taxTotal: 546943.5,
        grandTotal: 3585518.5,
        status: 'PROCUREMENT_PENDING',
        allocationProgress: 75,
        dispatchProgress: 0,
        paymentStatus: 'UNPAID',
        items: [
          {
            id: 'so-item-1',
            salesOrderId: 'so-1',
            productId: 'prd-lap-1',
            productName: 'Apple MacBook Pro 16" M3 Max 36GB RAM 1TB SSD',
            sku: 'PRD-LAP-MBP16',
            orderedQty: 5,
            reservedQty: 0,
            allocatedQty: 5,
            shortageQty: 0,
            dispatchedQty: 0,
            invoicedQty: 0,
            unitPrice: 332405,
            taxRate: 18,
            taxAmount: 299164.5,
            lineTotal: 1961189.5,
            itemStatus: 'FULLY_ALLOCATED',
          },
          {
            id: 'so-item-2',
            salesOrderId: 'so-1',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            sku: 'PRD-MOB-IP16PM',
            orderedQty: 10,
            reservedQty: 0,
            allocatedQty: 5,
            shortageQty: 5,
            dispatchedQty: 0,
            invoicedQty: 0,
            unitPrice: 137655,
            taxRate: 18,
            taxAmount: 247779,
            lineTotal: 1624329,
            itemStatus: 'SHORTAGE',
          }
        ],
        createdAt: '2026-02-23T15:00:00Z',
        updatedAt: '2026-02-23T15:05:00Z',
      }
    ];

    // 12. Stock Allocations for SO-1
    this.stockAllocations = [
      {
        id: 'alloc-1',
        salesOrderId: 'so-1',
        salesOrderItemId: 'so-item-1',
        productId: 'prd-lap-1',
        warehouseId: 'wh-1',
        warehouseName: 'Central Warehouse - Mumbai Hub',
        allocatedQty: 5,
        status: 'ALLOCATED',
        allocatedAt: '2026-02-23T15:02:00Z',
      },
      {
        id: 'alloc-2',
        salesOrderId: 'so-1',
        salesOrderItemId: 'so-item-2',
        productId: 'prd-mob-1',
        warehouseId: 'wh-1',
        warehouseName: 'Central Warehouse - Mumbai Hub',
        allocatedQty: 5,
        status: 'ALLOCATED',
        allocatedAt: '2026-02-23T15:02:00Z',
      }
    ];

    // 13. Purchase Indent for Shortage of 5 iPhones
    this.purchaseIndents = [
      {
        id: 'ind-1',
        indentCode: 'IND-2026-0001',
        salesOrderId: 'so-1',
        status: 'PO_CREATED',
        createdByUserId: 'usr-4',
        items: [
          {
            id: 'ind-item-1',
            purchaseIndentId: 'ind-1',
            salesOrderId: 'so-1',
            salesOrderItemId: 'so-item-2',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            sku: 'PRD-MOB-IP16PM',
            requiredQty: 10,
            availableQty: 5,
            shortageQty: 5,
            targetWarehouseId: 'wh-1',
            targetWarehouseName: 'Central Warehouse - Mumbai Hub',
            requiredDate: '2026-03-10',
            assignedVendorId: 'ven-1',
            status: 'PO_ASSIGNED',
          }
        ],
        createdAt: '2026-02-23T15:03:00Z',
      }
    ];

    // 14. Purchase Order created for the Indent
    this.purchaseOrders = [
      {
        id: 'po-1',
        poCode: 'PO-2026-0001',
        vendorId: 'ven-1',
        vendorName: 'Apple & Premium Tech Distributors',
        receivingWarehouseId: 'wh-1',
        receivingWarehouseName: 'Central Warehouse - Mumbai Hub',
        createdByUserId: 'usr-6',
        orderDate: '2026-02-24',
        expectedDeliveryDate: '2026-03-02',
        subtotal: 605000,
        taxTotal: 108900,
        grandTotal: 713900,
        status: 'APPROVED',
        paymentTerms: 'NET_30',
        items: [
          {
            id: 'po-item-1',
            purchaseOrderId: 'po-1',
            purchaseIndentItemId: 'ind-item-1',
            salesOrderId: 'so-1',
            salesOrderItemId: 'so-item-2',
            productId: 'prd-mob-1',
            productName: 'Apple iPhone 16 Pro Max 256GB Desert Titanium',
            sku: 'PRD-MOB-IP16PM',
            orderedQty: 5,
            receivedQty: 0,
            acceptedQty: 0,
            rejectedQty: 0,
            unitRate: 121000,
            taxRate: 18,
            lineTotal: 713900,
          }
        ],
        createdAt: '2026-02-24T10:00:00Z',
      }
    ];

    // 15. Initial Customer Financial Ledger Records
    this.customerLedgers = [
      {
        id: 'cleg-1',
        customerId: 'cust-1',
        date: '2026-01-15',
        type: 'INVOICE',
        documentCode: 'INV-2026-0098',
        description: 'Sales Invoice for 5x Dell XPS Laptops',
        debit: 1325000,
        credit: 0,
        balance: 1325000,
      },
      {
        id: 'cleg-2',
        customerId: 'cust-1',
        date: '2026-01-20',
        type: 'PAYMENT',
        documentCode: 'PAY-2026-0054',
        description: 'Payment received via HDFC Bank Wire (Ref: TXN-887711)',
        debit: 0,
        credit: 1325000,
        balance: 0,
      }
    ];

    // 16. Initial Notifications
    this.notifications = [
      {
        id: 'notif-1',
        userId: 'usr-4',
        title: 'Stock Shortage Detected on SO-2026-0001',
        message: 'Order SO-2026-0001 has a shortage of 5 units iPhone 16 Pro Max. Purchase indent IND-2026-0001 auto-generated.',
        linkUrl: '/sales/orders/so-1',
        isRead: false,
        createdAt: '2026-02-23T15:03:00Z',
      }
    ];
  }
}

export const db = new DatabaseStore();

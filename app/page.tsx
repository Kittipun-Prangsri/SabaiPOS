"use client";

import { useEffect, useMemo, useState } from "react";
import {
  completeSale,
  seedProducts,
  totals,
  type CartItem,
  type HeldOrder,
  type PaymentMethod,
  type Product,
  type Sale,
} from "@/lib/pos";

const categories = ["ทั้งหมด", "กาแฟ", "เครื่องดื่ม", "เบเกอรี่", "ของใช้", "ขนม"];
const nav = [
  ["/icons/sell.jpg", "ขาย"],
  ["/icons/orders.jpg", "ออเดอร์"],
  ["/icons/products.jpg", "สินค้า"],
  ["/icons/stock.jpg", "สต๊อก"],
  ["/icons/customers.jpg", "ลูกค้า"],
  ["/icons/reports.jpg", "รายงาน"],
  ["/icons/settings.jpg", "ตั้งค่า"],
];

const productImages: Record<string, string> = {
  coffee: "/images/iced_americano.jpg",
  latte: "/images/iced_latte.jpg",
  tea: "/images/thai_iced_tea.jpg",
  bread: "/images/croissant.jpg",
  water: "/images/mineral_water.jpg",
  snack: "/images/potato_chips.jpg",
  tissue: "/images/pocket_tissue.jpg",
  milk: "/images/fresh_milk.jpg",
};

type OutboxItem = { id: string; payload: Record<string, unknown>; createdAt: string };

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  points: number;
};

type StockMovement = {
  id: string;
  product_id: string;
  products: { name: string } | null;
  type: "opening" | "purchase" | "sale" | "return" | "adjustment" | "transfer_in" | "transfer_out";
  quantity: number;
  balance_after: number;
  note: string | null;
  created_at: string;
};

export default function Home() {
  const [activeTab, setActiveTab] = useState<string>("ขาย");

  // Core POS States
  const [products, setProducts] = useState<Product[]>(seedProducts);
  const [category, setCategory] = useState("ทั้งหมด");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payment, setPayment] = useState<PaymentMethod>("เงินสด");
  const [notice, setNotice] = useState("");
  const [sales, setSales] = useState<Sale[]>([]);
  const [cashier, setCashier] = useState("มิน");
  const [databaseOnline, setDatabaseOnline] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [note, setNote] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("ลูกค้าทั่วไป");
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [report, setReport] = useState<{
    revenue: number;
    bills: number;
    average: number;
    reversed: number;
    topProducts?: Array<{ name: string; quantity: number; revenue: number }>;
  } | null>(null);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [receipt, setReceipt] = useState<{ sale: Sale; received: number; change: number } | null>(null);
  const [ready, setReady] = useState(false);

  // Additional Data Fetching States
  const [customersList, setCustomersList] = useState<Customer[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [loadingMovements, setLoadingMovements] = useState(false);

  // Search/Filter states for specific tabs
  const [searchCustomerQuery, setSearchCustomerQuery] = useState("");
  const [searchProductQuery, setSearchProductQuery] = useState("");
  const [searchStockQuery, setSearchStockQuery] = useState("");

  // Modals state
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showAdjustStockModal, setShowAdjustStockModal] = useState(false);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [showHoldBillModal, setShowHoldBillModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSelectCustomerModal, setShowSelectCustomerModal] = useState(false);

  // Form states
  const [newProductForm, setNewProductForm] = useState({
    name: "",
    category: "กาแฟ",
    price: "",
    stock: "",
    icon: "☕",
    sku: "",
  });
  const [newCustomerForm, setNewCustomerForm] = useState({ name: "", phone: "", email: "" });
  const [adjustStockForm, setAdjustStockForm] = useState({ productId: "", quantity: "", reason: "ตรวจนับสต๊อก" });
  const [holdBillForm, setHoldBillForm] = useState({ label: "" });
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [promptpayNumber, setPromptpayNumber] = useState("0800000000");
  const [promptpayName, setPromptpayName] = useState("ร้านเอริ คาเฟ่");

  // Load state from local storage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("flowpos-state");
      if (saved) {
        const data = JSON.parse(saved);
        setProducts(data.products ?? seedProducts);
        setCart(data.cart ?? []);
        setSales(data.sales ?? []);
        setHeldOrders(data.heldOrders ?? []);
        setOutbox(data.outbox ?? []);
      }
      const savedPromptPay = localStorage.getItem("sabai_pos_promptpay_number");
      if (savedPromptPay) {
        setPromptpayNumber(savedPromptPay);
      }
      const savedPromptPayName = localStorage.getItem("sabai_pos_promptpay_name");
      if (savedPromptPayName) {
        setPromptpayName(savedPromptPayName);
      }
    } finally {
      setReady(true);
    }
  }, []);

  // Fetch current user
  useEffect(() => {
    fetch("/api/me")
      .then((response) => response.json())
      .then((data) => {
        if (data.user?.displayName) setCashier(data.user.displayName);
      })
      .catch(() => {});
  }, []);

  // Initialize POS data from server
  const loadPosData = () => {
    fetch("/api/pos")
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json();
        setProducts(data.products);
        setSales(data.sales);
        setCart((current) =>
          current.flatMap((item) => {
            const product = (data.products as Product[]).find((candidate) => candidate.id === item.id);
            return product ? [{ ...product, qty: Math.min(item.qty, product.stock) }] : [];
          })
        );
        setDatabaseOnline(data.backend === "supabase");
      })
      .catch(() => setDatabaseOnline(false));
  };

  useEffect(() => {
    loadPosData();
  }, []);

  // Periodic offline retry & sync
  useEffect(() => {
    if (databaseOnline) return;
    const retry = () =>
      fetch("/api/pos")
        .then((response) => {
          if (response.ok) setDatabaseOnline(true);
        })
        .catch(() => {});
    window.addEventListener("online", retry);
    const timer = window.setInterval(retry, 15000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, [databaseOnline]);

  // Load held orders when database goes online
  useEffect(() => {
    if (!databaseOnline) return;
    fetch("/api/held-orders")
      .then((response) => response.json())
      .then((data) => {
        if (data.orders) setHeldOrders(data.orders);
      })
      .catch(() => {});
  }, [databaseOnline]);

  // Save state to local storage when ready
  useEffect(() => {
    if (ready) {
      localStorage.setItem(
        "flowpos-state",
        JSON.stringify({ products, cart, sales, heldOrders, outbox })
      );
    }
  }, [ready, products, cart, sales, heldOrders, outbox]);

  // Sync outbox queue when online
  useEffect(() => {
    if (!databaseOnline || !outbox.length) return;
    let cancelled = false;
    (async () => {
      for (const item of outbox) {
        try {
          const response = await fetch("/api/pos", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(item.payload),
          });
          if (!response.ok) break;
          if (!cancelled) {
            setOutbox((current) => current.filter((candidate) => candidate.id !== item.id));
          }
        } catch {
          break;
        }
      }
      if (!cancelled) {
        const response = await fetch("/api/pos");
        if (response.ok) {
          const data = await response.json();
          setProducts(data.products);
          setSales(data.sales);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [databaseOnline, outbox]);

  // Load customers from API
  const loadCustomers = async (q = "") => {
    setLoadingCustomers(true);
    try {
      const response = await fetch(`/api/customers?q=${encodeURIComponent(q)}`);
      if (response.ok) {
        const data = await response.json();
        setCustomersList(data.customers || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCustomers(false);
    }
  };

  // Load stock movements
  const loadMovements = async () => {
    setLoadingMovements(true);
    try {
      const response = await fetch("/api/inventory");
      if (response.ok) {
        const data = await response.json();
        setStockMovements(data.movements || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMovements(false);
    }
  };

  // Trigger tab data loads
  useEffect(() => {
    if (activeTab === "ลูกค้า") {
      loadCustomers(searchCustomerQuery);
    } else if (activeTab === "สต๊อก") {
      loadMovements();
    }
  }, [activeTab]);

  // Trigger customer search
  useEffect(() => {
    if (activeTab === "ลูกค้า") {
      const delayDebounceFn = setTimeout(() => {
        loadCustomers(searchCustomerQuery);
      }, 300);
      return () => clearTimeout(delayDebounceFn);
    }
  }, [searchCustomerQuery]);

  // Shown products (Sell Tab)
  const shownProducts = useMemo(() => {
    return products.filter(
      (p) =>
        (category === "ทั้งหมด" || p.category === category) &&
        p.name.toLowerCase().includes(query.toLowerCase())
    );
  }, [products, category, query]);

  // Calculations
  const { subtotal, tax, total } = useMemo(() => totals(cart, discount), [cart, discount]);

  // Synchronize state with customer display channel
  useEffect(() => {
    try {
      const channel = new BroadcastChannel("sabai_pos_customer_display");
      
      const sendState = () => {
        channel.postMessage({
          cart,
          subtotal,
          tax,
          discount,
          total,
          customerName,
          receipt,
          payment,
          showPaymentModal,
          promptpayNumber,
          promptpayName,
        });
      };

      // Broadcast changes
      sendState();

      // Listen for display window requests
      channel.onmessage = (event) => {
        if (event.data === "request_sync") {
          sendState();
        }
      };

      return () => {
        channel.close();
      };
    } catch {}
  }, [cart, subtotal, tax, discount, total, customerName, receipt, payment, showPaymentModal, promptpayNumber, promptpayName]);

  const playBeep = (type = "success") => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      if (type === "success") {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } else if (type === "error") {
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      }
    } catch {}
  };

  const playCheckoutChime = () => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      const gain2 = ctx.createGain();
      
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      
      osc1.frequency.setValueAtTime(523.25, now); // C5
      gain1.gain.setValueAtTime(0.05, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      
      osc2.frequency.setValueAtTime(783.99, now + 0.08); // G5
      gain2.gain.setValueAtTime(0.05, now + 0.08);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      
      osc1.start(now);
      osc1.stop(now + 0.15);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.25);
    } catch {}
  };

  // Cart Operations
  const addToCart = (p: Product) => {
    if (receipt) setReceipt(null);
    setCart((c) => {
      const found = c.find((i) => i.id === p.id);
      if ((found?.qty ?? 0) >= p.stock) {
        playBeep("error");
        triggerNotice(`สต๊อก ${p.name} ไม่เพียงพอ`);
        return c;
      }
      playBeep("success");
      return found
        ? c.map((i) => (i.id === p.id ? { ...i, qty: i.qty + 1 } : i))
        : [...c, { ...p, qty: 1 }];
    });
  };

  const adjustQty = (id: Product["id"], d: number) => {
    setCart((c) =>
      c
        .map((i) => {
          if (i.id === id) {
            const nextQty = i.qty + d;
            if (nextQty > i.stock) {
              playBeep("error");
              triggerNotice(`สต๊อก ${i.name} มีเพียงแค่ ${i.stock} ชิ้น`);
              return i;
            }
            playBeep("success");
            return { ...i, qty: nextQty };
          }
          return i;
        })
        .filter((i) => i.qty > 0)
    );
  };

  const triggerNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  const resetBill = () => {
    setCart([]);
    setDiscount(0);
    setNote("");
    setCustomerId(null);
    setCustomerName("ลูกค้าทั่วไป");
    setReceipt(null);
  };

  // Submit Restoring/Recalling a Held Order
  const recallSpecificBill = async (order: HeldOrder) => {
    if (cart.length && !window.confirm("แทนที่บิลปัจจุบันด้วยบิลที่พักไว้หรือไม่?")) return;
    if (databaseOnline) {
      const response = await fetch(`/api/held-orders?id=${encodeURIComponent(order.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json();
        triggerNotice(data.error ?? "เรียกบิลไม่สำเร็จ");
        return;
      }
    }
    setCart(order.items);
    setDiscount(order.discount);
    setNote(order.note);
    setCustomerId(order.customerId);
    setCustomerName(order.customerName);
    setHeldOrders((orders) => orders.filter((item) => item.id !== order.id));
    setActiveTab("ขาย");
    triggerNotice(`เรียกบิล ${order.label} แล้ว`);
  };

  // Delete Held Order
  const deleteHeldBill = async (id: string) => {
    if (!window.confirm("คุณต้องการลบบิลที่พักนี้หรือไม่?")) return;
    if (databaseOnline) {
      const response = await fetch(`/api/held-orders?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json();
        triggerNotice(data.error ?? "ลบบิลไม่สำเร็จ");
        return;
      }
    }
    setHeldOrders((orders) => orders.filter((item) => item.id !== id));
    triggerNotice("ลบบิลที่พักเรียบร้อย");
  };

  // Hold current bill
  const handleHoldBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    const label = holdBillForm.label.trim();
    if (!label) return;

    let order: HeldOrder = {
      id: crypto.randomUUID(),
      label: label,
      items: cart,
      discount,
      note,
      customerId,
      customerName,
      createdAt: new Date().toISOString(),
    };

    if (databaseOnline) {
      try {
        const response = await fetch("/api/held-orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(order),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        order = { ...data.order, customerName };
      } catch (error) {
        triggerNotice(error instanceof Error ? error.message : "พักบิลออนไลน์ไม่สำเร็จ");
        return;
      }
    }
    setHeldOrders((orders) => [order, ...orders]);
    resetBill();
    setShowHoldBillModal(false);
    setHoldBillForm({ label: "" });
    triggerNotice(databaseOnline ? "พักบิลบน Supabase แล้ว" : "พักบิลบนเครื่องแล้ว");
  };

  // Refresh POS
  const refreshPos = async () => {
    const response = await fetch("/api/pos");
    const data = await response.json();
    if (response.ok) {
      setProducts(data.products);
      setSales(data.sales);
    }
  };

  // Add Product Form Submit
  const handleAddProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { name, category, price, stock, icon, sku } = newProductForm;
    if (!name.trim() || !category.trim() || !sku.trim() || !price || !stock) {
      triggerNotice("กรุณากรอกข้อมูลสินค้าให้ครบถ้วน");
      return;
    }

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category: category.trim(),
          sku: sku.trim(),
          price: Number(price),
          stock: Number(stock),
          icon: icon.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        triggerNotice(data.error ?? "เพิ่มสินค้าไม่สำเร็จ");
        return;
      }
      await refreshPos();
      setShowAddProductModal(false);
      setNewProductForm({ name: "", category: "กาแฟ", price: "", stock: "", icon: "☕", sku: "" });
      triggerNotice("เพิ่มสินค้าเรียบร้อย");
    } catch (error) {
      triggerNotice("เพิ่มสินค้าไม่สำเร็จ");
    }
  };

  // Adjust Stock Form Submit
  const handleAdjustStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { productId, quantity, reason } = adjustStockForm;
    if (!productId || quantity === "" || !reason.trim()) {
      triggerNotice("กรุณากรอกข้อมูลให้ครบถ้วน");
      return;
    }

    try {
      const response = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId,
          quantity: Number(quantity),
          reason: reason.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        triggerNotice(data.error ?? "ปรับสต๊อกไม่สำเร็จ");
        return;
      }
      await refreshPos();
      await loadMovements();
      setShowAdjustStockModal(false);
      setAdjustStockForm({ productId: "", quantity: "", reason: "ตรวจนับสต๊อก" });
      triggerNotice("ปรับสต๊อกสินค้าเรียบร้อย");
    } catch (error) {
      triggerNotice("ปรับสต๊อกสินค้าไม่สำเร็จ");
    }
  };

  // Create Customer Form Submit
  const handleAddCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { name, phone, email } = newCustomerForm;
    if (!name.trim()) {
      triggerNotice("กรุณากรอกชื่อลูกค้า");
      return;
    }

    try {
      const response = await fetch("/api/customers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        triggerNotice(data.error ?? "เพิ่มลูกค้าไม่สำเร็จ");
        return;
      }

      // If we are in the POS page, auto-select this customer
      if (showSelectCustomerModal) {
        setCustomerId(data.customer.id);
        setCustomerName(data.customer.name);
        setShowSelectCustomerModal(false);
      } else {
        await loadCustomers(searchCustomerQuery);
      }

      setShowAddCustomerModal(false);
      setNewCustomerForm({ name: "", phone: "", email: "" });
      triggerNotice("เพิ่มลูกค้าเรียบร้อย");
    } catch (error) {
      triggerNotice("เพิ่มลูกค้าไม่สำเร็จ");
    }
  };

  // Open Report tab and fetch statistics
  const openReport = () => {
    fetch("/api/reports")
      .then((response) => response.json())
      .then((data) => {
        if (!data.error) setReport(data);
      })
      .catch(() => {});
  };

  // Reverse Sale
  const reverseSale = async (sale: Sale) => {
    if (!sale.databaseId) return;
    const mode = window.confirm("กด OK เพื่อคืนเงิน หรือ Cancel เพื่อยกเลิกบิล") ? "refunded" : "voided";
    const reason = window.prompt(mode === "refunded" ? "เหตุผลการคืนเงิน" : "เหตุผลการยกเลิก");
    if (!reason) return;

    try {
      const response = await fetch("/api/sales/reverse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          saleId: sale.databaseId,
          reason,
          status: mode,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        triggerNotice(data.error ?? "ย้อนรายการไม่สำเร็จ");
        return;
      }
      setSales((current) =>
        current.map((item) => (item.databaseId === sale.databaseId ? { ...item, status: mode } : item))
      );
      const refreshed = await fetch("/api/pos").then((result) => result.json());
      if (refreshed.products) setProducts(refreshed.products);
      if (activeTab === "รายงาน") openReport();
      triggerNotice(mode === "refunded" ? "คืนเงินและคืนสต๊อกแล้ว" : "ยกเลิกบิลและคืนสต๊อกแล้ว");
    } catch {
      triggerNotice("ย้อนรายการไม่สำเร็จ");
    }
  };

  // Handle Checkout Click
  const handleCheckoutClick = () => {
    if (!cart.length) return;
    setCashReceivedInput(total.toFixed(2));
    setShowPaymentModal(true);
  };

  // Checkout process submit
  const executeCheckout = async () => {
    try {
      const received = payment === "เงินสด" ? Number(cashReceivedInput) : total;
      if (!Number.isFinite(received) || received < total) {
        playBeep("error");
        triggerNotice("จำนวนเงินที่รับไม่เพียงพอ");
        return;
      }

      const result = completeSale(products, cart, payment, cashier, discount, note);
      let sale = result.sale;
      let synced = false;
      const idempotencyKey = crypto.randomUUID();
      const payload = {
        items: cart.map((item) => ({ id: item.id, qty: item.qty })),
        payment,
        customerId,
        discount,
        note,
        idempotencyKey,
      };

      if (databaseOnline) {
        try {
          const response = await fetch("/api/pos", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "บันทึกการขายไม่สำเร็จ");
          sale = {
            ...sale,
            id: data.sale.id,
            databaseId: data.sale.databaseId,
            createdAt: data.sale.createdAt,
          };
          synced = true;
        } catch (error) {
          if (error instanceof TypeError) {
            setOutbox((items) => [
              ...items,
              { id: idempotencyKey, payload, createdAt: new Date().toISOString() },
            ]);
            setDatabaseOnline(false);
          } else throw error;
        }
      } else {
        setOutbox((items) => [
          ...items,
          { id: idempotencyKey, payload, createdAt: new Date().toISOString() },
        ]);
      }

      playCheckoutChime();
      setProducts(result.products);
      setSales((s) => [sale, ...s]);
      setReceipt({ sale, received, change: received - total });
      resetBill();
      setShowPaymentModal(false);
      triggerNotice(
        `บิล ${sale.id} รับชำระ ฿${total.toFixed(2)} เรียบร้อย${
          synced ? " · บันทึก Supabase แล้ว" : ` · รอซิงก์ ${outbox.length + 1} บิล`
        }`
      );
    } catch (error) {
      playBeep("error");
      triggerNotice(error instanceof Error ? error.message : "ปิดการขายไม่สำเร็จ");
    }
  };

  // Quick Select Customer Handler
  const handleSelectCustomer = (cust: Customer | null) => {
    if (cust) {
      setCustomerId(cust.id);
      setCustomerName(cust.name);
    } else {
      setCustomerId(null);
      setCustomerName("ลูกค้าทั่วไป");
    }
    setShowSelectCustomerModal(false);
  };

  return (
    <main className="pos-shell">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="brand flex flex-col items-center gap-2 mb-6 justify-center">
          <div className="w-14 h-14 xl:w-20 xl:h-20 rounded-full overflow-hidden border-2 border-[#e6d8c2] bg-white shadow-md flex items-center justify-center flex-shrink-0">
            <img src="/icons/logo_mark.jpg" alt="ARI Logo" className="w-full h-full object-cover scale-110" />
          </div>
          <div className="text-center hidden xl:block">
            <div className="text-lg font-extrabold tracking-wider text-[#29483a] uppercase font-sans">ARI</div>
            <div className="text-[9px] font-bold tracking-widest text-[#8b8579] uppercase">CAFE & SHOP</div>
          </div>
        </div>
        <nav>
          {nav.map(([icon, tabText]) => {
            const isActive = activeTab === tabText;
            let badge = 0;
            if (tabText === "ออเดอร์") badge = heldOrders.length;

            return (
              <button
                key={tabText}
                onClick={() => {
                  setActiveTab(tabText);
                  if (tabText === "รายงาน") openReport();
                }}
                className={isActive ? "active" : ""}
              >
                <span className="w-7 h-7 rounded-md overflow-hidden flex items-center justify-center bg-white shadow-sm border border-gray-100 flex-shrink-0 mr-1.5 p-0">
                  <img src={icon} alt={tabText} className="w-full h-full object-cover" />
                </span>
                {tabText}
                {badge > 0 && <span className="ml-auto text-xs px-2 py-0.5 bg-red-500 text-white rounded-full">{badge}</span>}
              </button>
            );
          })}
        </nav>
        <div className="operator">
          <div className="avatar">{cashier.slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{cashier}</strong>
            <small>แคชเชียร์</small>
          </div>
          <span>⌄</span>
        </div>
      </aside>

      {/* Main Tab Screens */}
      <section className="catalog">
        {/* Top Header */}
        <header>
          <div>
            <h1 className="flex items-center gap-2">
              สวัสดี, {cashier} <span className="text-yellow-500 animate-pulse">☀</span>
            </h1>
            <p>สาขาอารีย์ · กะเช้า</p>
          </div>
          <div className="status">
            <i className={databaseOnline ? "bg-green-500" : "offline"} />{" "}
            {databaseOnline
              ? "เชื่อมต่อ Supabase"
              : `โหมดออฟไลน์${outbox.length ? ` · รอซิงก์ ${outbox.length}` : ""}`}{" "}
            <button
              onClick={() => window.open("/customer-display", "customer_display", "width=1024,height=768")}
              className="flex items-center gap-1.5 px-3 py-2 border border-[#e6d8c2] bg-white rounded-xl shadow-sm text-xs font-semibold cursor-pointer hover:bg-[#fdfaf4] transition-all hover:scale-105 active:scale-95 mr-1"
            >
              <span>🖥</span>
              <span>จอฝั่งลูกค้า</span>
            </button>
            <button aria-label="แจ้งเตือน" className="flex items-center justify-center">
              <span>♧</span>
              <b>{outbox.length}</b>
            </button>
          </div>
        </header>

        {/* Tab 1: Sell / POS screen */}
        {activeTab === "ขาย" && (
          <div className="space-y-4">
            <div className="search-row">
              <label>
                ⌕
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (shownProducts.length > 0) {
                        addToCart(shownProducts[0]);
                        setQuery("");
                      }
                    }
                  }}
                  placeholder="ค้นหาสินค้า หรือป้อนชื่อ..."
                />
                <span className="text-gray-400 text-lg">▥</span>
              </label>
              <button className="hold cursor-pointer hover:bg-amber-100 transition-colors" onClick={() => {
                if (cart.length > 0) {
                  setHoldBillForm({ label: customerName !== "ลูกค้าทั่วไป" ? customerName : `บิลพัก-${Date.now().toString().slice(-4)}` });
                  setShowHoldBillModal(true);
                } else {
                  triggerNotice("ไม่มีสินค้าในตะกร้าสำหรับพักบิล");
                }
              }}>
                ☕ พักบิล
              </button>
            </div>

            <div className="categories">
              {categories.map((c, i) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={category === c ? "active" : ""}
                >
                  <span>{["▦", "☕", "♨", "🥐", "▣", "◇"][i]}</span>
                  {c}
                </button>
              ))}
            </div>

            <div className="product-grid">
              {shownProducts.map((p) => (
                <button className="product cursor-pointer group" key={p.id} onClick={() => addToCart(p)}>
                  <div className={`product-art ${p.tone} overflow-hidden rounded-xl relative flex items-center justify-center`}>
                    {productImages[p.tone] ? (
                      <img
                        src={productImages[p.tone]}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-200 absolute inset-0"
                      />
                    ) : (
                      <span className="group-hover:scale-110 transition-transform duration-200 z-10">{p.icon}</span>
                    )}
                    <small className="shadow-sm absolute bottom-2 left-2 z-10 font-bold">สต๊อก {p.stock}</small>
                  </div>
                  <strong>{p.name}</strong>
                  <b>฿{p.price}</b>
                </button>
              ))}
            </div>
            {!shownProducts.length && <div className="empty">ไม่พบสินค้าที่ค้นหา</div>}
            <footer className="text-gray-400">แสดง {shownProducts.length} จาก {products.length} รายการ</footer>
          </div>
        )}

        {/* Tab 2: Held Orders */}
        {activeTab === "ออเดอร์" && (
          <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-6">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-800">รายการบิลที่พักไว้</h2>
                <p className="text-gray-500 text-sm">รายการบิลขายชั่วคราวที่รอดำเนินการต่อ</p>
              </div>
              <span className="bg-amber-100 text-amber-800 font-bold px-3 py-1 rounded-full text-sm">
                {heldOrders.length} บิล
              </span>
            </div>

            {heldOrders.length === 0 ? (
              <div className="text-center py-20 text-gray-400">
                <span className="text-5xl block mb-2">☕</span>
                <p className="font-semibold text-lg">ไม่มีบิลที่พักไว้ในระบบ</p>
                <small className="text-gray-400">สามารถกด "พักบิล" ในหน้าขายเพื่อบันทึกชั่วคราวได้</small>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {heldOrders.map((order) => {
                  const billTotal = order.items.reduce((sum, it) => sum + it.price * it.qty, 0) - order.discount;
                  const billTax = Math.round(billTotal * 0.07 * 100) / 100;
                  const netTotal = billTotal + billTax;

                  return (
                    <div
                      key={order.id}
                      className="border border-[#e6d8c2] rounded-xl p-5 hover:shadow-lg transition-shadow bg-[#fffdfa] flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <strong className="text-lg text-gray-800 font-bold">{order.label}</strong>
                          <span className="text-xs text-gray-400">{new Date(order.createdAt).toLocaleString("th-TH")}</span>
                        </div>
                        <p className="text-sm text-gray-500 mb-4">ลูกค้า: {order.customerName}</p>

                        <div className="space-y-1.5 border-t border-b border-dashed border-gray-100 py-3 mb-4">
                          {order.items.map((item) => (
                            <div key={item.id} className="text-sm flex justify-between text-gray-600">
                              <span>
                                {item.name} <small className="text-gray-400">x{item.qty}</small>
                              </span>
                              <span>฿{item.price * item.qty}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-4">
                          <span className="text-gray-500 font-medium">ยอดสุทธิ:</span>
                          <strong className="text-xl text-[#d85d2f]">฿{netTotal.toFixed(2)}</strong>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => recallSpecificBill(order)}
                            className="bg-[#78947a] text-white py-2 px-3 rounded-lg text-sm font-semibold hover:bg-[#637d65] transition-colors cursor-pointer"
                          >
                            เรียกคืนบิล
                          </button>
                          <button
                            onClick={() => deleteHeldBill(order.id)}
                            className="border border-[#d85d2f] text-[#d85d2f] py-2 px-3 rounded-lg text-sm font-semibold hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            ลบรายการ
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Products Management */}
        {activeTab === "สินค้า" && (
          <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row gap-4 sm:justify-between sm:items-center border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-800">จัดการข้อมูลสินค้า</h2>
                <p className="text-gray-500 text-sm">ข้อมูลและสถานะสินค้าขายทั้งหมดในร้าน</p>
              </div>
              <button
                onClick={() => {
                  setNewProductForm({
                    name: "",
                    category: "กาแฟ",
                    price: "",
                    stock: "",
                    icon: "☕",
                    sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
                  });
                  setShowAddProductModal(true);
                }}
                className="bg-[#29483a] text-white px-5 py-2.5 rounded-xl font-bold hover:bg-[#1a3126] transition-colors flex items-center gap-2 self-start cursor-pointer"
              >
                <span>＋</span> เพิ่มสินค้าใหม่
              </button>
            </div>

            <div className="flex gap-4">
              <input
                className="border border-[#e6d8c2] px-4 py-2 rounded-xl flex-1 focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                placeholder="ค้นหาชื่อสินค้า..."
                value={searchProductQuery}
                onChange={(e) => setSearchProductQuery(e.target.value)}
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-100">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f7f2e8] text-gray-700 font-bold border-b border-[#e6d8c2]">
                    <th className="p-4">รูปไอคอน</th>
                    <th className="p-4">ชื่อสินค้า</th>
                    <th className="p-4">หมวดหมู่</th>
                    <th className="p-4">ราคาขาย</th>
                    <th className="p-4">สต๊อกปัจจุบัน</th>
                    <th className="p-4">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {products
                    .filter((p) => p.name.toLowerCase().includes(searchProductQuery.toLowerCase()))
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-[#fffdf8] align-middle">
                        <td className="p-4">
                          <div className="w-12 h-12 rounded-xl bg-gray-100 overflow-hidden flex items-center justify-center text-3xl border border-gray-100">
                            {productImages[p.tone] ? (
                              <img src={productImages[p.tone]} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              p.icon
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="font-semibold text-gray-800">{p.name}</div>
                          <small className="text-gray-400 font-mono">ID: {p.id}</small>
                        </td>
                        <td className="p-4">
                          <span className="bg-gray-100 text-gray-800 text-xs px-2.5 py-1 rounded-full font-medium">
                            {p.category}
                          </span>
                        </td>
                        <td className="p-4 font-bold text-gray-800">฿{p.price.toFixed(2)}</td>
                        <td className="p-4">
                          <span className={`font-semibold ${p.stock <= 5 ? "text-red-500 font-bold" : "text-gray-700"}`}>
                            {p.stock} ชิ้น
                          </span>
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-600 bg-green-50 px-2 py-1 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                            เปิดใช้งาน
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Stock / Inventory */}
        {activeTab === "สต๊อก" && (
          <div className="space-y-6">
            {/* Stock Actions */}
            <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center border-b border-gray-100 pb-4 gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">จัดการสต๊อกและคลังสินค้า</h2>
                  <p className="text-gray-500 text-sm">การปรับปรุงสต๊อกสินค้าและประวัติการเคลื่อนไหว</p>
                </div>
                <button
                  onClick={() => {
                    setAdjustStockForm({
                      productId: products[0]?.id ? String(products[0].id) : "",
                      quantity: "",
                      reason: "ตรวจนับสต๊อก",
                    });
                    setShowAdjustStockModal(true);
                  }}
                  className="bg-[#d85d2f] text-white px-5 py-2.5 rounded-xl font-bold hover:bg-[#b04820] transition-colors flex items-center gap-2 self-start cursor-pointer"
                >
                  ⚙ ปรับปรุงยอดสต๊อก
                </button>
              </div>

              {/* Warnings for low stock */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3">
                  <span className="text-3xl">⚠️</span>
                  <div>
                    <h3 className="text-red-800 font-bold">สินค้าใกล้หมดคลัง</h3>
                    <p className="text-red-700 text-sm">
                      {products.filter((p) => p.stock <= 5).length} รายการสต๊อกต่ำกว่าเกณฑ์การแจ้งเตือน
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Pivot table list / movements list */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Product Stock Level Summary */}
              <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex justify-between items-center">
                  ยอดคงเหลือปัจจุบัน
                  <input
                    className="border border-[#e6d8c2] px-3 py-1.5 rounded-lg text-sm w-44 font-normal focus:outline-none"
                    placeholder="ค้นสินค้า..."
                    value={searchStockQuery}
                    onChange={(e) => setSearchStockQuery(e.target.value)}
                  />
                </h3>
                <div className="overflow-auto max-h-[400px] border border-gray-100 rounded-xl">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="bg-gray-50 border-b border-[#e6d8c2] text-gray-700 font-semibold">
                        <th className="p-3">สินค้า</th>
                        <th className="p-3 text-right">จำนวนคลัง</th>
                        <th className="p-3">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {products
                        .filter((p) => p.name.toLowerCase().includes(searchStockQuery.toLowerCase()))
                        .map((p) => (
                          <tr key={p.id} className="hover:bg-gray-50">
                            <td className="p-3 flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-gray-100 overflow-hidden flex items-center justify-center text-2xl border border-gray-100">
                                {productImages[p.tone] ? (
                                  <img src={productImages[p.tone]} alt={p.name} className="w-full h-full object-cover" />
                                ) : (
                                  p.icon
                                )}
                              </div>
                              <span className="font-semibold text-gray-800">{p.name}</span>
                            </td>
                            <td className="p-3 text-right font-bold text-gray-800">{p.stock}</td>
                            <td className="p-3">
                              {p.stock <= 5 ? (
                                <span className="bg-red-100 text-red-800 text-xs px-2 py-0.5 rounded-full font-bold">
                                  สต๊อกต่ำ
                                </span>
                              ) : (
                                <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full font-bold">
                                  ปกติ
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Stock Movements Ledger */}
              <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4 flex justify-between items-center">
                  สมุดบัญชีคลังสินค้า (Stock Ledger)
                  <button onClick={loadMovements} className="text-xs text-blue-600 hover:underline">รีเฟรช</button>
                </h3>
                <div className="overflow-auto max-h-[400px] border border-gray-100 rounded-xl">
                  {loadingMovements ? (
                    <div className="text-center py-10 text-gray-400">กำลังโหลดประวัติคลังสินค้า...</div>
                  ) : stockMovements.length === 0 ? (
                    <div className="text-center py-20 text-gray-400">ไม่มีข้อมูลความเคลื่อนไหวคลังสินค้า</div>
                  ) : (
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="bg-gray-50 border-b border-[#e6d8c2] text-gray-700 font-semibold">
                          <th className="p-3">เวลาบันทึก</th>
                          <th className="p-3">สินค้า</th>
                          <th className="p-3">ประเภท</th>
                          <th className="p-3 text-right">จำนวน</th>
                          <th className="p-3 text-right">ยอดคงเหลือ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {stockMovements.map((move) => {
                          const isPositive = move.quantity > 0;
                          return (
                            <tr key={move.id} className="hover:bg-gray-50">
                              <td className="p-3 text-xs text-gray-500">
                                {new Date(move.created_at).toLocaleString("th-TH", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </td>
                              <td className="p-3 font-semibold text-gray-800">{move.products?.name ?? "ไม่ระบุสินค้า"}</td>
                              <td className="p-3">
                                <span
                                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                    move.type === "sale"
                                      ? "bg-blue-100 text-blue-800"
                                      : move.type === "adjustment"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-green-100 text-green-800"
                                  }`}
                                >
                                  {move.type === "sale"
                                    ? "ขาย"
                                    : move.type === "adjustment"
                                    ? "ปรับสต๊อก"
                                    : move.type === "return"
                                    ? "คืนของ"
                                    : "นำเข้า"}
                                </span>
                              </td>
                              <td className={`p-3 text-right font-bold ${isPositive ? "text-green-600" : "text-red-600"}`}>
                                {isPositive ? `+${move.quantity}` : move.quantity}
                              </td>
                              <td className="p-3 text-right font-semibold text-gray-600">{move.balance_after}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Customers Management */}
        {activeTab === "ลูกค้า" && (
          <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row gap-4 sm:justify-between sm:items-center border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-800">จัดการข้อมูลลูกค้า (CRM)</h2>
                <p className="text-gray-500 text-sm">รายชื่อลูกค้าสมาชิกและคะแนนสะสมในระบบ</p>
              </div>
              <button
                onClick={() => {
                  setNewCustomerForm({ name: "", phone: "", email: "" });
                  setShowAddCustomerModal(true);
                }}
                className="bg-[#29483a] text-white px-5 py-2.5 rounded-xl font-bold hover:bg-[#1a3126] transition-colors flex items-center gap-2 self-start cursor-pointer"
              >
                <span>＋</span> สมัครสมาชิกใหม่
              </button>
            </div>

            <div className="flex gap-4">
              <input
                className="border border-[#e6d8c2] px-4 py-2 rounded-xl flex-1 focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                placeholder="ค้นหาตามชื่อ หรือเบอร์โทรศัพท์..."
                value={searchCustomerQuery}
                onChange={(e) => setSearchCustomerQuery(e.target.value)}
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-100">
              {loadingCustomers ? (
                <div className="text-center py-10 text-gray-400">กำลังโหลดลูกค้า...</div>
              ) : customersList.length === 0 ? (
                <div className="text-center py-20 text-gray-400">ไม่พบคลิกสมัครสมาชิกเพื่อเพิ่มลูกค้าคนแรก</div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f7f2e8] text-gray-700 font-bold border-b border-[#e6d8c2]">
                      <th className="p-4">ชื่อ-นามสกุล</th>
                      <th className="p-4">เบอร์โทรศัพท์</th>
                      <th className="p-4">อีเมล</th>
                      <th className="p-4 text-right">คะแนนสะสม</th>
                      <th className="p-4">สถานะสมาชิก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-700">
                    {customersList.map((cust) => (
                      <tr key={cust.id} className="hover:bg-[#fffdf8]">
                        <td className="p-4">
                          <div className="font-semibold text-gray-800">{cust.name}</div>
                          <small className="text-gray-400 font-mono text-xs">ID: {cust.id}</small>
                        </td>
                        <td className="p-4 font-semibold">{cust.phone ?? "-"}</td>
                        <td className="p-4 text-gray-600">{cust.email ?? "-"}</td>
                        <td className="p-4 text-right font-bold text-emerald-700">{cust.points} pts</td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                            Active Member
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Tab 6: Reports / Dashboard */}
        {activeTab === "รายงาน" && (
          <div className="space-y-6">
            {report && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-[#e6d8c2] p-5 shadow-sm">
                  <small className="text-gray-400 font-bold block mb-1">ยอดขายสุทธิวันนี้</small>
                  <strong className="text-3xl text-emerald-700">฿{report.revenue.toFixed(2)}</strong>
                </div>
                <div className="bg-white rounded-2xl border border-[#e6d8c2] p-5 shadow-sm">
                  <small className="text-gray-400 font-bold block mb-1">จำนวนบิลขาย</small>
                  <strong className="text-3xl text-gray-800">{report.bills} บิล</strong>
                </div>
                <div className="bg-white rounded-2xl border border-[#e6d8c2] p-5 shadow-sm">
                  <small className="text-gray-400 font-bold block mb-1">ยอดซื้อเฉลี่ย / บิล</small>
                  <strong className="text-3xl text-[#d85d2f]">฿{report.average.toFixed(2)}</strong>
                </div>
                <div className="bg-white rounded-2xl border border-[#e6d8c2] p-5 shadow-sm">
                  <small className="text-gray-400 font-bold block mb-1">ยกเลิก/คืนเงินวันนี้</small>
                  <strong className="text-3xl text-red-600">{report.reversed} บิล</strong>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Sales History list */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-4">
                <h3 className="text-xl font-bold text-gray-800">ประวัติการขายล่าสุด (ระบบ Supabase)</h3>
                <div className="overflow-auto max-h-[420px] border border-gray-100 rounded-xl">
                  {sales.length === 0 ? (
                    <div className="text-center py-20 text-gray-400">ยังไม่มีประวัติการขาย</div>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="bg-gray-50 border-b border-[#e6d8c2] text-gray-700 font-semibold">
                          <th className="p-3">เลขบิล</th>
                          <th className="p-3">เวลา</th>
                          <th className="p-3">ช่องทาง</th>
                          <th className="p-3 text-right">ยอดรวม</th>
                          <th className="p-3 text-center">สถานะ</th>
                          <th className="p-3 text-center">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-gray-700">
                        {sales.map((sale) => (
                          <tr key={sale.id} className="hover:bg-gray-50">
                            <td className="p-3 font-mono font-bold text-gray-800">{sale.id}</td>
                            <td className="p-3 text-xs text-gray-500">
                              {new Date(sale.createdAt).toLocaleString("th-TH")}
                            </td>
                            <td className="p-3">{sale.payment}</td>
                            <td className="p-3 text-right font-bold">฿{sale.total.toFixed(2)}</td>
                            <td className="p-3 text-center">
                              {sale.status === "refunded" ? (
                                <span className="bg-orange-100 text-orange-800 text-xs px-2 py-0.5 rounded-full font-bold">
                                  คืนเงิน
                                </span>
                              ) : sale.status === "voided" ? (
                                <span className="bg-red-100 text-red-800 text-xs px-2 py-0.5 rounded-full font-bold">
                                  ยกเลิก
                                </span>
                              ) : (
                                <span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full font-bold">
                                  สำเร็จ
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <div className="flex gap-2 justify-center">
                                <button
                                  onClick={() => setReceipt({ sale, received: sale.total, change: 0 })}
                                  className="text-xs text-blue-600 font-bold hover:underline cursor-pointer"
                                >
                                  ดูใบเสร็จ
                                </button>
                                {sale.status === "completed" && sale.databaseId && (
                                  <button
                                    onClick={() => reverseSale(sale)}
                                    className="text-xs text-red-500 font-bold hover:underline cursor-pointer"
                                  >
                                    คืนเงิน/ยกเลิก
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Best selling products */}
              <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-4">
                <h3 className="text-xl font-bold text-gray-800">10 อันดับสินค้าขายดี</h3>
                {report?.topProducts && report.topProducts.length > 0 ? (
                  <div className="space-y-4">
                    {report.topProducts.map((p, idx) => {
                      const maxRevenue = Math.max(...(report.topProducts?.map((x) => x.revenue) || [1]));
                      const pct = (p.revenue / maxRevenue) * 100;

                      return (
                        <div key={p.name} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-semibold text-gray-700">
                              {idx + 1}. {p.name}
                            </span>
                            <span className="text-gray-500 text-xs font-bold">{p.quantity} ชิ้น (฿{p.revenue.toFixed(0)})</span>
                          </div>
                          <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                            <div
                              className="bg-[#78947a] h-full rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-20 text-gray-400">ไม่มีข้อมูลยอดขายดีสินค้า</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 7: Settings */}
        {activeTab === "ตั้งค่า" && (
          <div className="bg-white rounded-2xl border border-[#e6d8c2] p-6 space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">ตั้งค่าระบบหน้าร้าน</h2>
              <p className="text-gray-500 text-sm">ข้อมูลร้านค้า พนักงาน และสถานะอุปกรณ์</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Cashier profile info */}
              <div className="border border-[#e6d8c2] rounded-xl p-5 bg-[#fffdfb] space-y-4">
                <h3 className="text-lg font-bold text-gray-800 border-b border-gray-100 pb-2">พนักงานที่เข้าใช้งาน</h3>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-amber-100 text-amber-800 text-2xl font-bold rounded-full flex items-center justify-center border border-[#e6d8c2]">
                    {cashier.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-bold text-xl text-gray-800">{cashier}</h4>
                    <p className="text-gray-500 text-sm">บทบาท: แคชเชียร์หน้าร้าน</p>
                    <p className="text-gray-400 text-xs mt-1">สิทธิ์: ขายสินค้า / ดูยอดสต๊อก / จัดการสมาชิก</p>
                  </div>
                </div>
              </div>

              {/* DB and offline storage status */}
              <div className="border border-[#e6d8c2] rounded-xl p-5 bg-[#fffdfb] space-y-4">
                <h3 className="text-lg font-bold text-gray-800 border-b border-gray-100 pb-2">สถานะเซิร์ฟเวอร์ฐานข้อมูล</h3>
                <div className="space-y-2 text-sm text-gray-700">
                  <div className="flex justify-between">
                    <span>การเชื่อมต่อ Supabase:</span>
                    <strong className={databaseOnline ? "text-green-600 font-bold" : "text-amber-600 font-bold"}>
                      {databaseOnline ? "เชื่อมต่อแล้ว (Online)" : "ขาดการเชื่อมต่อ (Offline)"}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>บิลขายรอยิงซิงก์ค้างคา (Outbox):</span>
                    <strong className={outbox.length > 0 ? "text-amber-600 font-bold" : "text-gray-600"}>
                      {outbox.length} บิล
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>โหมดสำรองจำลองข้อมูล:</span>
                    <strong className="text-blue-600">เปิดใช้งาน (LocalStorage)</strong>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    onClick={loadPosData}
                    className="w-full bg-[#78947a] text-white py-2 rounded-lg font-semibold hover:bg-[#637d65] transition-colors cursor-pointer"
                  >
                    ทดสอบและรีดึงข้อมูลใหม่
                  </button>
                </div>
              </div>

              {/* PromptPay Settings */}
              <div className="border border-[#e6d8c2] rounded-xl p-5 bg-[#fffdfb] space-y-4 md:col-span-2">
                <h3 className="text-lg font-bold text-gray-800 border-b border-gray-100 pb-2">💳 ตั้งค่าบัญชีรับชำระเงิน QR พร้อมเพย์</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-700">หมายเลขพร้อมเพย์ร้านค้า (เบอร์โทรศัพท์ หรือ เลขบัตรประชาชน)</label>
                      <input
                        type="text"
                        className="w-full border border-[#e6d8c2] px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#78947a] text-sm font-semibold"
                        placeholder="เช่น 0812345678 หรือ 1100101234567"
                        value={promptpayNumber}
                        onChange={(e) => {
                          const val = e.target.value.replace(/[^0-9]/g, ""); // Keep only numbers
                          setPromptpayNumber(val);
                          localStorage.setItem("sabai_pos_promptpay_number", val);
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-gray-700">ชื่อบัญชีร้านค้า / ผู้รับเงิน (แสดงคู่กับ QR ให้ลูกค้าตรวจสอบ)</label>
                      <input
                        type="text"
                        className="w-full border border-[#e6d8c2] px-3 py-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#78947a] text-sm font-semibold"
                        placeholder="เช่น ร้านเอริ คาเฟ่ หรือ นายสมชาย"
                        value={promptpayName}
                        onChange={(e) => {
                          setPromptpayName(e.target.value);
                          localStorage.setItem("sabai_pos_promptpay_name", e.target.value);
                        }}
                      />
                      <p className="text-[10px] text-gray-400">หมายเหตุ: ข้อมูลนี้จะถูกบันทึกไว้ในเครื่องแคชเชียร์ปัจจุบันเพื่อความปลอดภัยสูงสุด</p>
                    </div>
                  <div className="bg-white border border-[#e6d8c2] rounded-xl p-4 flex flex-col items-center justify-center space-y-2">
                    <span className="text-xs font-bold text-[#002f6c]">ตัวอย่างการสแกนจ่ายเงิน</span>
                    <div className="w-32 h-32 bg-gray-50 border border-gray-100 rounded-lg flex items-center justify-center overflow-hidden p-1">
                      {promptpayNumber ? (
                        <img
                          src={`https://promptpay.io/${promptpayNumber}/99.00.png`}
                          alt="PromptPay Preview"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-xs text-gray-400 text-center">ป้อนหมายเลขพร้อมเพย์ด้านซ้ายเพื่อดูพรีวิว</div>
                      )}
                    </div>
                    {promptpayNumber && (
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                        พร้อมใช้งาน: {promptpayNumber} (ทดสอบยอด ฿99.00)
                      </span>
                    )}
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </section>

      {/* POS Cart Sidebar (Only visible in POS/Sell tab) */}
      {activeTab === "ขาย" && (
        <aside className="cart">
          <div className="cart-title">
            <h2 className="font-bold text-gray-800">รายการขาย</h2>
            <span className="font-mono text-sm text-gray-400">#A-0248</span>
          </div>

          <button
            className="customer cursor-pointer hover:bg-gray-50 transition-colors w-full"
            onClick={() => {
              loadCustomers();
              setShowSelectCustomerModal(true);
            }}
          >
            <span>♙ {customerName}</span>
            <span className="text-gray-400 text-xs">เปลี่ยน ⌄</span>
          </button>

          <div className="cart-list flex-1 space-y-2">
            {cart.length ? (
              cart.map((item) => (
                <div className="cart-item" key={item.id}>
                  <div className={`mini ${item.tone} overflow-hidden rounded-lg flex items-center justify-center border border-gray-100`}>
                    {productImages[item.tone] ? (
                      <img src={productImages[item.tone]} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      item.icon
                    )}
                  </div>
                  <div className="item-main">
                    <strong className="font-bold text-gray-800 text-sm truncate block max-w-[150px]">{item.name}</strong>
                    {item.category === "กาแฟ" && <small>หวาน 25%</small>}
                    <div className="stepper mt-1">
                      <button onClick={() => adjustQty(item.id, -1)} className="hover:bg-gray-100 cursor-pointer">−</button>
                      <span className="font-semibold text-gray-800">{item.qty}</span>
                      <button onClick={() => adjustQty(item.id, 1)} className="hover:bg-gray-100 cursor-pointer">＋</button>
                    </div>
                  </div>
                  <button className="trash cursor-pointer hover:text-red-700" onClick={() => setCart((c) => c.filter((x) => x.id !== item.id))}>
                    ⌫
                  </button>
                  <b className="font-bold text-gray-800 text-right">฿{item.price * item.qty}</b>
                </div>
              ))
            ) : (
              <div className="cart-empty my-16 text-center text-gray-400">
                <span className="text-5xl block mb-2">🛍️</span>
                <strong>ยังไม่มีสินค้าในตะกร้า</strong>
                <small className="text-xs">เลือกสินค้าจากทางด้านซ้ายเพื่อเพิ่มในรายการ</small>
              </div>
            )}
          </div>

          {/* Cart summary calculations */}
          <div className="summary bg-[#fffefc] border-t border-dashed border-[#e6d8c2] pt-4 space-y-2 mt-4">
            <p className="text-sm flex justify-between text-gray-600">
              <span>ยอดรวมสินค้า</span>
              <b className="font-semibold text-gray-800">฿{subtotal.toFixed(2)}</b>
            </p>
            <p className="text-sm flex justify-between text-gray-600">
              <span>ส่วนลดท้ายบิล</span>
              <b className="font-semibold text-gray-800">฿{discount.toFixed(2)}</b>
            </p>
            <p className="text-sm flex justify-between text-gray-600">
              <span>ภาษี (VAT 7%)</span>
              <b className="font-semibold text-gray-800">฿{tax.toFixed(2)}</b>
            </p>
            <div className="border-t border-dashed border-[#e6d8c2] pt-4 flex justify-between text-2xl font-bold text-[#d85d2f] mt-2">
              <span>สุทธิ</span>
              <span>฿{total.toFixed(2)}</span>
            </div>
          </div>

          <div className="payments my-4 grid grid-cols-3 gap-2">
            {(
              [
                ["▣", "เงินสด"],
                ["▦", "QR"],
                ["▤", "บัตร"],
              ] as const
            ).map(([icon, p]) => (
              <button
                className={`py-3 text-sm font-semibold rounded-xl border border-[#e6d8c2] cursor-pointer hover:bg-amber-50/50 transition-colors ${
                  payment === p ? "active font-bold border-[#78947a] bg-[#f1f6ed]" : "bg-[#fbf6ec]"
                }`}
                onClick={() => setPayment(p)}
                key={p}
              >
                <span className="mr-1">{icon}</span>
                {p}
              </button>
            ))}
          </div>

          <button
            className="pay cursor-pointer font-bold text-lg py-4 w-full shadow-lg rounded-xl hover:shadow-xl transition-shadow disabled:opacity-40 disabled:cursor-not-allowed text-white bg-gradient-to-r from-[#d9552d] to-[#e9753f]"
            disabled={!cart.length}
            onClick={handleCheckoutClick}
          >
            ชำระเงิน <b>฿{total.toFixed(2)}</b>
          </button>

          <div className="cart-actions mt-3 grid grid-cols-2 gap-2 text-sm font-semibold">
            <button
              onClick={() => {
                const val = window.prompt("ส่วนลดท้ายบิล (บาท)", String(discount));
                const num = Number(val);
                if (Number.isFinite(num) && num >= 0) {
                  setDiscount(Math.min(num, subtotal));
                }
              }}
              className="py-2.5 border border-[#e6d8c2] bg-[#fffaf0] rounded-xl hover:bg-orange-50/50 transition-colors cursor-pointer"
            >
              ◇ ป้อนส่วนลด
            </button>
            <button
              onClick={() => setNote(window.prompt("ใส่หมายเหตุบิล", note) ?? note)}
              className="py-2.5 border border-[#e6d8c2] bg-[#fffaf0] rounded-xl hover:bg-orange-50/50 transition-colors cursor-pointer"
            >
              ▤ {note ? "แก้หมายเหตุ" : "ใส่หมายเหตุ"}
            </button>
          </div>
        </aside>
      )}

      {/* Global Notifications */}
      {notice && <div className="toast animate-bounce">✓ {notice}</div>}

      {/* MODAL 1: Hold Bill Modal */}
      {showHoldBillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <form onSubmit={handleHoldBillSubmit} className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800">☕ พักบิลชั่วคราว</h3>
                <button
                  type="button"
                  onClick={() => setShowHoldBillModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-gray-700">ชื่ออ้างอิง หรือหมายเลขโต๊ะ</label>
                <input
                  autoFocus
                  required
                  className="w-full border border-[#e6d8c2] px-3.5 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น โต๊ะ 3, คุณสมชาย, สั่งเพิ่ม..."
                  value={holdBillForm.label}
                  onChange={(e) => setHoldBillForm({ label: e.target.value })}
                />
              </div>
              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowHoldBillModal(false)}
                  className="flex-1 border border-gray-300 py-3 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#78947a] text-white py-3 rounded-xl font-semibold hover:bg-[#637d65] transition-colors cursor-pointer"
                >
                  ยืนยันพักบิล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add Product Modal */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <form onSubmit={handleAddProductSubmit} className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800">📦 เพิ่มข้อมูลสินค้าใหม่</h3>
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">ชื่อสินค้า</label>
                <input
                  required
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น อเมริกาโน่น้ำส้ม"
                  value={newProductForm.name}
                  onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">หมวดหมู่</label>
                  <select
                    className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                    value={newProductForm.category}
                    onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                  >
                    {categories.filter((c) => c !== "ทั้งหมด").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">รหัสบาร์โค้ด / SKU</label>
                  <input
                    required
                    className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                    value={newProductForm.sku}
                    onChange={(e) => setNewProductForm({ ...newProductForm, sku: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">ราคาขายสินค้า (฿)</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                    placeholder="80"
                    value={newProductForm.price}
                    onChange={(e) => setNewProductForm({ ...newProductForm, price: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-700">จำนวนสต๊อกแรกเริ่ม</label>
                  <input
                    required
                    type="number"
                    min="0"
                    className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                    placeholder="30"
                    value={newProductForm.stock}
                    onChange={(e) => setNewProductForm({ ...newProductForm, stock: e.target.value })}
                  />
                </div>
              </div>

              {/* Emoji Icons Selection grid */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-700 block">เลือกรูปไอคอนรูปภาพหลัก</label>
                <div className="grid grid-cols-6 gap-2">
                  {["☕", "🥛", "🧋", "🥐", "🍰", "💧", "🍟", "🧻", "📦", "🥤", "🍩", "🍪"].map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setNewProductForm({ ...newProductForm, icon: em })}
                      className={`text-2xl p-2 rounded-lg border transition-colors cursor-pointer ${
                        newProductForm.icon === em
                          ? "bg-amber-100 border-[#78947a]"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#29483a] text-white py-2.5 rounded-xl font-semibold hover:bg-[#1b3126] transition-colors cursor-pointer"
                >
                  บันทึกสินค้าใหม่
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Adjust Stock Modal */}
      {showAdjustStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <form onSubmit={handleAdjustStockSubmit} className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800">⚙ ปรับยอดคลังสินค้า</h3>
                <button
                  type="button"
                  onClick={() => setShowAdjustStockModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">เลือกสินค้าในคลัง</label>
                <select
                  required
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  value={adjustStockForm.productId}
                  onChange={(e) => setAdjustStockForm({ ...adjustStockForm, productId: e.target.value })}
                >
                  <option value="" disabled>--- กรุณาเลือกสินค้า ---</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.icon} {p.name} (สต๊อกปัจจุบัน: {p.stock})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">ยอดสต๊อกสุทธิอันใหม่ (ชิ้น)</label>
                <input
                  required
                  type="number"
                  min="0"
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น ปรับเป็น 10"
                  value={adjustStockForm.quantity}
                  onChange={(e) => setAdjustStockForm({ ...adjustStockForm, quantity: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">เหตุผลการปรับปรุงสต๊อก</label>
                <select
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl bg-white focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  value={adjustStockForm.reason}
                  onChange={(e) => setAdjustStockForm({ ...adjustStockForm, reason: e.target.value })}
                >
                  <option value="ตรวจนับสต๊อก">ตรวจนับสต๊อก</option>
                  <option value="สินค้าชำรุดเสียหาย">สินค้าชำรุดเสียหาย</option>
                  <option value="รับของเข้าสาขาเพิ่มเติม">รับของเข้าสาขาเพิ่มเติม</option>
                  <option value="คืนสินค้าให้ซัพพลายเออร์">คืนสินค้าให้ซัพพลายเออร์</option>
                  <option value="ปรับปรุงยอดขายย้อนหลัง">ปรับปรุงยอดขายย้อนหลัง</option>
                </select>
              </div>
              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdjustStockModal(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#d85d2f] text-white py-2.5 rounded-xl font-semibold hover:bg-[#b04820] transition-colors cursor-pointer"
                >
                  ปรับสต๊อกสินค้า
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Add Customer Modal */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <form onSubmit={handleAddCustomerSubmit} className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800">👤 สมัครสมาชิกใหม่</h3>
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600"
                >
                  ×
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">ชื่อ-นามสกุล สมาชิก</label>
                <input
                  required
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น คุณสมชาย รักดี"
                  value={newCustomerForm.name}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">เบอร์โทรศัพท์ติดต่อ</label>
                <input
                  type="tel"
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น 0812345678"
                  value={newCustomerForm.phone}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-700">อีเมล (ถ้ามี)</label>
                <input
                  type="email"
                  className="w-full border border-[#e6d8c2] px-3 py-2.5 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                  placeholder="เช่น somchai@gmail.com"
                  value={newCustomerForm.email}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
                />
              </div>
              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="flex-1 border border-gray-300 py-2.5 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#29483a] text-white py-2.5 rounded-xl font-semibold hover:bg-[#1b3126] transition-colors cursor-pointer"
                >
                  บันทึกข้อมูลสมาชิก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Payment Calculator Screen */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <div className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                  💵 ชำระเงินค่าสินค้า
                </h3>
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">ยอดสุทธิที่ต้องจ่าย:</span>
                  <strong className="text-2xl text-[#d85d2f]">฿{total.toFixed(2)}</strong>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 font-medium">วิธีจ่ายเงิน:</span>
                  <span className="font-bold bg-[#f1f6ed] text-[#29483a] px-2.5 py-1 rounded-full text-sm">
                    {payment}
                  </span>
                </div>
              </div>

              {payment === "เงินสด" ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700">รับยอดเงินสด (บาท)</label>
                    <input
                      autoFocus
                      type="number"
                      min="0"
                      step="0.01"
                      className="w-full text-2xl font-bold border border-[#e6d8c2] px-3.5 py-2.5 rounded-xl text-right text-emerald-800 focus:outline-none focus:ring-1 focus:ring-[#78947a]"
                      value={cashReceivedInput}
                      onChange={(e) => setCashReceivedInput(e.target.value)}
                    />
                  </div>

                  {/* Cash Change Quick Calculations */}
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      ["พอดี", total],
                      ["+50", Math.ceil(total / 50) * 50],
                      ["+100", Math.ceil(total / 100) * 100],
                      ["+500", Math.ceil(total / 500) * 500],
                      ["+1000", Math.ceil(total / 1000) * 1000],
                    ].map(([label, amtVal]) => {
                      const amount = Number(amtVal);
                      if (amount < total && label !== "พอดี") return null;

                      return (
                        <button
                          key={label}
                          onClick={() => setCashReceivedInput(amount.toFixed(2))}
                          className="bg-gray-100 hover:bg-amber-100 border border-gray-200 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer text-gray-700"
                        >
                          {label} (฿{amount})
                        </button>
                      );
                    })}
                  </div>

                  {/* Calculate Change in real-time */}
                  {Number(cashReceivedInput) >= total ? (
                    <div className="flex justify-between items-center bg-green-50 border border-green-200 rounded-xl p-3 text-green-800">
                      <span className="font-bold">เงินทอนลูกค้า:</span>
                      <strong className="text-2xl">
                        ฿{(Number(cashReceivedInput) - total).toFixed(2)}
                      </strong>
                    </div>
                  ) : (
                    <div className="text-red-500 text-sm font-bold bg-red-50 p-3 rounded-xl border border-red-200">
                      ⚠️ ยอดเงินที่ป้อนยังไม่เพียงพอกับราคาสุทธิ
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center space-y-4">
                  {payment === "QR" ? (
                    <div className="space-y-3">
                      <div className="w-44 h-44 bg-white border border-[#e6d8c2] rounded-2xl mx-auto flex flex-col items-center justify-center overflow-hidden p-2 shadow-sm relative">
                        <div className="absolute top-1 bg-[#002f6c] text-[8px] font-bold text-white px-2 py-0.5 rounded tracking-wide scale-90">PromptPay</div>
                        <img 
                          src={`https://promptpay.io/${promptpayNumber}/${total.toFixed(2)}.png`} 
                          alt="PromptPay QR Code" 
                          className="w-full h-full object-contain mt-2.5"
                        />
                      </div>
                      <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded-lg border border-gray-100 max-w-[280px] mx-auto space-y-0.5">
                        <div className="flex justify-between"><span>ผู้รับเงิน:</span><strong>{promptpayName}</strong></div>
                        <div className="flex justify-between"><span>พร้อมเพย์:</span><strong>{promptpayNumber}</strong></div>
                      </div>
                    </div>
                  ) : (
                    <div className="w-40 h-40 bg-gray-50 border border-dashed border-[#e6d8c2] rounded-xl mx-auto flex items-center justify-center text-4xl">
                      💳 CARD
                    </div>
                  )}
                  <p className="text-gray-500 text-sm">
                    {payment === "QR"
                      ? "แสดง QR Code ด้านบน (หรือบนจอฝั่งลูกค้า) ให้สแกนเพื่อจ่ายเงิน"
                      : "รูดหรือแตะบัตรเครดิตลูกค้าที่เครื่องรับบัตร"}
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-3">
                <button
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 border border-gray-300 py-3 rounded-xl font-semibold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  disabled={payment === "เงินสด" && Number(cashReceivedInput) < total}
                  onClick={executeCheckout}
                  className="flex-1 bg-[#d85d2f] text-white py-3 rounded-xl font-semibold hover:bg-[#b04820] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  ยืนยันชำระเงิน
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Select Customer Modal */}
      {showSelectCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-[#e6d8c2]">
            <div className="p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-gray-100 pb-3">
                <h3 className="text-xl font-bold text-gray-800">👤 เลือกข้อมูลลูกค้า</h3>
                <button
                  onClick={() => setShowSelectCustomerModal(false)}
                  className="text-2xl text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  autoFocus
                  className="border border-[#e6d8c2] px-3.5 py-2.5 rounded-xl flex-1 focus:outline-none"
                  placeholder="ค้นหาลูกค้าตามชื่อ/เบอร์โทร..."
                  value={searchCustomerQuery}
                  onChange={(e) => setSearchCustomerQuery(e.target.value)}
                />
                <button
                  onClick={() => setShowAddCustomerModal(true)}
                  className="bg-[#29483a] text-white px-4 rounded-xl text-sm font-bold hover:bg-[#1b3126] cursor-pointer"
                >
                  ＋ สมาชิกใหม่
                </button>
              </div>

              <div className="max-h-[300px] overflow-auto divide-y divide-gray-100 border border-gray-100 rounded-xl">
                {loadingCustomers ? (
                  <div className="text-center py-5 text-gray-400">กำลังค้นหาข้อมูล...</div>
                ) : (
                  <>
                    <button
                      onClick={() => handleSelectCustomer(null)}
                      className="w-full text-left p-3.5 hover:bg-gray-50 flex justify-between items-center font-bold text-[#d85d2f]"
                    >
                      <span>👤 ลูกค้าทั่วไป (ไม่ลงทะเบียน)</span>
                      <span className="text-xs">✓ เลือก</span>
                    </button>
                    {customersList.map((cust) => (
                      <button
                        key={cust.id}
                        onClick={() => handleSelectCustomer(cust)}
                        className="w-full text-left p-3.5 hover:bg-gray-50 flex justify-between items-center cursor-pointer text-gray-800"
                      >
                        <div>
                          <div className="font-bold">{cust.name}</div>
                          <small className="text-gray-400 text-xs font-semibold">{cust.phone || "ไม่มีเบอร์โทร"}</small>
                        </div>
                        <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                          {cust.points} pts
                        </span>
                      </button>
                    ))}
                    {customersList.length === 0 && (
                      <div className="text-center py-10 text-gray-400">ไม่พบคลิกสมาชิกใหม่เพื่อเพิ่มข้อมูล</div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: Receipt Modal (Always Printable) */}
      {receipt && (
        <div className="receipt-backdrop">
          <section className="receipt border border-[#e6d8c2]">
            <h2 className="font-bold text-xl text-gray-800 mb-1">ARI CAFE & SHOP</h2>
            <p className="text-gray-600 text-sm">ใบเสร็จ {receipt.sale.id}</p>
            <small className="text-gray-400 mb-4 block">
              {new Date(receipt.sale.createdAt).toLocaleString("th-TH")}
            </small>

            <div className="space-y-1.5 border-t border-b border-dashed border-gray-200 py-3 my-3">
              {receipt.sale.items.map((item) => (
                <div key={item.id} className="text-sm flex justify-between text-gray-700">
                  <span>
                    {item.name} × {item.qty}
                  </span>
                  <b>฿{(item.price * item.qty).toFixed(2)}</b>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-sm text-gray-700">
              <div className="flex justify-between">
                <span>ยอดรวมสินค้า</span>
                <b>฿{receipt.sale.subtotal.toFixed(2)}</b>
              </div>
              <div className="flex justify-between text-green-600">
                <span>ส่วนลดท้ายบิล</span>
                <b>-฿{receipt.sale.discount.toFixed(2)}</b>
              </div>
              <div className="flex justify-between">
                <span>ภาษี (VAT 7%)</span>
                <b>฿{receipt.sale.tax.toFixed(2)}</b>
              </div>
              <div className="receipt-total font-bold text-lg text-gray-900 pt-2 flex justify-between">
                <span>ยอดรวมสุทธิ</span>
                <b>฿{receipt.sale.total.toFixed(2)}</b>
              </div>
              <div className="flex justify-between pt-2 text-gray-500">
                <span>รับเงิน ({receipt.sale.payment})</span>
                <b>฿{receipt.received.toFixed(2)}</b>
              </div>
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>เงินทอนลูกค้า</span>
                <b>฿{receipt.change.toFixed(2)}</b>
              </div>
            </div>

            <p className="text-center text-sm text-gray-500 font-semibold mt-6">ขอบคุณที่ใช้บริการค่ะ</p>
            <footer className="mt-6 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 bg-gray-100 border border-gray-300 py-2.5 rounded-xl font-bold hover:bg-gray-200 cursor-pointer"
              >
                🖨️ พิมพ์ใบเสร็จ
              </button>
              <button
                onClick={() => setReceipt(null)}
                className="flex-1 bg-[#29483a] text-white py-2.5 rounded-xl font-bold hover:bg-[#1a3126] cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

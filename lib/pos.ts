export type Product = { id: number | string; name: string; category: string; price: number; stock: number; icon: string; tone: string };
export type CartItem = Product & { qty: number };
export type PaymentMethod = "เงินสด" | "QR" | "บัตร";
export type Sale = { id: string; databaseId?: string; status?: "completed" | "voided" | "refunded"; items: CartItem[]; payment: PaymentMethod; subtotal: number; discount: number; tax: number; total: number; cashier: string; createdAt: string; note?: string };
export type HeldOrder = { id: string; label: string; items: CartItem[]; discount: number; note: string; customerId: string | null; customerName: string; createdAt: string };

export const seedProducts: Product[] = [
  {id:1,name:"อเมริกาโน่เย็น",category:"กาแฟ",price:65,stock:45,icon:"☕",tone:"coffee"},
  {id:2,name:"ลาเต้เย็น",category:"กาแฟ",price:75,stock:32,icon:"🥛",tone:"latte"},
  {id:3,name:"ชาไทย",category:"เครื่องดื่ม",price:60,stock:28,icon:"🧋",tone:"tea"},
  {id:4,name:"ครัวซองต์เนยสด",category:"เบเกอรี่",price:75,stock:18,icon:"🥐",tone:"bread"},
  {id:5,name:"น้ำแร่",category:"เครื่องดื่ม",price:15,stock:60,icon:"💧",tone:"water"},
  {id:6,name:"มันฝรั่งทอด",category:"ขนม",price:35,stock:40,icon:"🍟",tone:"snack"},
  {id:7,name:"ทิชชูพกพา",category:"ของใช้",price:25,stock:55,icon:"🧻",tone:"tissue"},
  {id:8,name:"นมสด 1 ลิตร",category:"ของใช้",price:59,stock:25,icon:"🥛",tone:"milk"},
];

export const totals = (cart: CartItem[], requestedDiscount = 0) => {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = Math.min(Math.max(requestedDiscount, 0), subtotal);
  const tax = Math.round((subtotal - discount) * 0.07 * 100) / 100;
  const total = Math.round((subtotal - discount + tax) * 100) / 100;
  return { subtotal, discount, tax, total };
};

export function completeSale(products: Product[], cart: CartItem[], payment: PaymentMethod, cashier: string, discount = 0, note = "") {
  if (!cart.length) throw new Error("ไม่มีสินค้าในตะกร้า");
  for (const item of cart) {
    const product = products.find((candidate) => candidate.id === item.id);
    if (!product || item.qty > product.stock) throw new Error(`สต๊อก ${item.name} ไม่เพียงพอ`);
  }
  const amount = totals(cart, discount);
  const sale: Sale = { id: `A-${Date.now().toString().slice(-6)}`, items: cart, payment, ...amount, cashier, note, createdAt: new Date().toISOString() };
  const nextProducts = products.map((product) => ({ ...product, stock: product.stock - (cart.find((item) => item.id === product.id)?.qty ?? 0) }));
  return { sale, products: nextProducts };
}

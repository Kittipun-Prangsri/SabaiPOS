"use client";

import { useEffect, useState } from "react";

interface CartItem {
  id: string | number;
  name: string;
  price: number;
  qty: number;
  tone?: string;
}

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

export default function CustomerDisplay() {
  const [data, setData] = useState<{
    cart: CartItem[];
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
    customerName: string;
    receipt: {
      sale: any;
      received: number;
      change: number;
    } | null;
    payment: string;
    showPaymentModal: boolean;
    promptpayNumber: string;
    promptpayName: string;
  }>({
    cart: [],
    subtotal: 0,
    tax: 0,
    discount: 0,
    total: 0,
    customerName: "ลูกค้าทั่วไป",
    receipt: null,
    payment: "เงินสด",
    showPaymentModal: false,
    promptpayNumber: "0800000000",
    promptpayName: "ร้านเอริ คาเฟ่",
  });

  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const slideImages = [
    { src: "/images/iced_americano.jpg", title: "Americano เย็นชื่นใจ", desc: "เมล็ดกาแฟอาราบิก้าคั่วกลางระดับพรีเมียม" },
    { src: "/images/iced_latte.jpg", title: "Latte นุ่มละมุน", desc: "นมสดแท้ 100% ผสมดับเบิ้ลช็อตเอสเพรสโซ่" },
    { src: "/images/thai_iced_tea.jpg", title: "ชาไทยต้นตำรับ", desc: "กลิ่นหอมชาใต้แท้ๆ เข้มข้นหวานมันพอดี" },
    { src: "/images/croissant.jpg", title: "Croissant อบใหม่", desc: "เนยแท้นำเข้าจากฝรั่งเศส กรอบนอกนุ่มใน" },
  ];

  useEffect(() => {
    // Listen to main POS screen changes
    const channel = new BroadcastChannel("sabai_pos_customer_display");
    channel.onmessage = (event) => {
      if (event.data !== "request_sync") {
        setData(event.data);
      }
    };

    // Request sync from active POS tab on mount
    channel.postMessage("request_sync");

    // Auto rotate background ads when cart is empty
    const interval = setInterval(() => {
      setActiveImageIndex((prev) => (prev + 1) % slideImages.length);
    }, 4500);

    return () => {
      channel.close();
      clearInterval(interval);
    };
  }, []);

  const hasItems = data.cart.length > 0;
  const isPaid = data.receipt !== null;

  return (
    <div className="min-height-screen bg-[#fffdf8] text-[#302d27] font-sans flex flex-col h-screen overflow-hidden select-none">
      {/* Brand Header Banner */}
      <header className="h-16 border-b border-[#e6d8c2] bg-white/80 backdrop-blur px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden border border-[#e6d8c2] bg-white flex items-center justify-center">
            <img src="/icons/logo_mark.jpg" alt="ARI Logo" className="w-full h-full object-cover scale-110" />
          </div>
          <div>
            <div className="text-md font-black tracking-wider text-[#29483a] uppercase">ARI</div>
            <div className="text-[8px] font-bold tracking-widest text-[#8b8579] uppercase">CAFE & SHOP</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse"></span>
          <span className="text-xs font-semibold text-[#78947a]">ลูกค้าทั่วไป (Customer View)</span>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Cart Items or Slideshow Advertisement */}
        <div className="flex-1 border-r border-[#e6d8c2] flex flex-col bg-white overflow-hidden relative">
          {hasItems ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="px-6 py-4 bg-[#fbf6ec] border-b border-[#e6d8c2] flex justify-between items-center">
                <span className="font-bold text-[#29483a]">รายการสินค้าของคุณ</span>
                <span className="text-xs font-semibold text-[#8c8478] bg-[#f7f2e8] px-2.5 py-1 rounded-full">
                  {data.cart.reduce((sum, item) => sum + item.qty, 0)} ชิ้น
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {data.cart.map((item) => {
                  const imgPath = item.tone && productImages[item.tone]
                    ? productImages[item.tone]
                    : `/images/iced_americano.jpg`;

                  return (
                    <div key={item.id} className="flex items-center justify-between border-b border-[#f7f2e8] pb-4">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#e6d8c2] bg-gray-50 flex-shrink-0">
                          <img src={imgPath} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <h3 className="font-bold text-lg text-[#302d27]">{item.name}</h3>
                          <span className="font-mono text-sm text-[#78947a]">
                            ฿{item.price.toFixed(2)} x {item.qty}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-xl font-bold text-[#29483a]">
                          ฿{(item.price * item.qty).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            // Idle State: Ads Slideshow
            <div className="flex-1 relative overflow-hidden flex flex-col justify-end p-12">
              <div className="absolute inset-0 z-0">
                {slideImages.map((slide, idx) => (
                  <div
                    key={slide.src}
                    className={`absolute inset-0 transition-opacity duration-1000 ${
                      idx === activeImageIndex ? "opacity-100 scale-100" : "opacity-0 scale-105"
                    }`}
                  >
                    <img src={slide.src} alt={slide.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  </div>
                ))}
              </div>
              <div className="relative z-10 text-white max-w-lg space-y-2">
                <span className="text-[#d8a84e] font-bold text-sm tracking-widest uppercase">เมนูแนะนำวันนี้</span>
                <h2 className="text-4xl font-extrabold tracking-tight">
                  {slideImages[activeImageIndex].title}
                </h2>
                <p className="text-gray-300 text-sm">
                  {slideImages[activeImageIndex].desc}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Side: Price Summary and Totals */}
        <div className="w-[420px] bg-[#fdfaf4] p-8 flex flex-col justify-between">
          <div className="space-y-6">
            {/* Customer CRM card info */}
            <div className="bg-white border border-[#e6d8c2] rounded-2xl p-4 flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-[#78947a] text-white flex items-center justify-center font-bold text-sm">
                  {data.customerName.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div className="text-xs text-[#8c8478]">ลูกค้าปัจจุบัน</div>
                  <div className="font-bold text-[#302d27]">{data.customerName}</div>
                </div>
              </div>
              <span className="text-[10px] font-bold bg-[#f1f6ed] text-[#29483a] px-2 py-0.5 rounded border border-[#cbe2be]">
                สมาชิกสะสมแต้ม
              </span>
            </div>

            {/* Subtotal Breakdowns */}
            <div className="space-y-3.5 border-b border-dashed border-[#e6d8c2] pb-6">
              <div className="flex justify-between text-sm text-[#8c8478]">
                <span>มูลค่าสินค้า</span>
                <span className="font-mono font-medium">฿{data.subtotal.toFixed(2)}</span>
              </div>
              {data.discount > 0 && (
                <div className="flex justify-between text-sm text-[#d85d2f]">
                  <span>ส่วนลดพิเศษ</span>
                  <span className="font-mono font-semibold">-฿{data.discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm text-[#8c8478]">
                <span>ภาษีมูลค่าเพิ่ม (VAT 7%)</span>
                <span className="font-mono font-medium">฿{data.tax.toFixed(2)}</span>
              </div>
            </div>

            {/* Big Total Box */}
            <div className="bg-[#29483a] text-white rounded-3xl p-6 shadow-md flex flex-col justify-between h-[180px]">
              <span className="text-sm font-bold tracking-wider text-green-200 uppercase">ยอดสุทธิที่ต้องชำระ</span>
              <div className="flex justify-between items-baseline">
                <span className="text-2xl font-bold">฿</span>
                <span className="font-mono text-6xl font-black tracking-tight">
                  {data.total.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-[#8c8478]">
            โปรดตรวจสอบความถูกต้องของรายการและยอดเงินชำระ
          </div>
        </div>
      </div>

      {/* Customer Payment Processing Overlay */}
      {data.showPaymentModal && !isPaid && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-md z-40 flex items-center justify-center p-8 animate-fade-in">
          <div className="bg-white w-[460px] rounded-3xl p-8 shadow-2xl border border-[#e6d8c2] text-center space-y-6">
            {data.payment === "QR" ? (
              <div className="space-y-5">
                <div className="flex items-center justify-center gap-2 bg-[#002f6c] text-white py-2 px-4 rounded-xl font-bold text-sm tracking-wide w-fit mx-auto">
                  <span>Prompt Pay</span>
                  <span className="text-[10px] bg-sky-500 px-1.5 py-0.5 rounded text-white font-black">พร้อมเพย์</span>
                </div>
                <h3 className="text-xl font-black text-gray-800">สแกนเพื่อชำระเงิน</h3>
                
                <div className="w-56 h-56 bg-white border-2 border-gray-100 rounded-2xl mx-auto flex items-center justify-center shadow-inner overflow-hidden p-2">
                  <img 
                    src={`https://promptpay.io/${data.promptpayNumber}/${data.total.toFixed(2)}.png`} 
                    alt="PromptPay QR Code" 
                    className="w-full h-full object-contain"
                  />
                </div>
                
                <div className="space-y-1.5 bg-[#fbf6ec] border border-[#e6d8c2] p-3 rounded-2xl max-w-xs mx-auto text-xs text-gray-700">
                  <div className="flex justify-between">
                    <span className="font-semibold text-gray-500">ชื่อบัญชี:</span>
                    <strong className="text-gray-800">{data.promptpayName}</strong>
                  </div>
                  <div className="flex justify-between border-t border-[#e6d8c2]/50 pt-1.5">
                    <span className="font-semibold text-gray-500">หมายเลข:</span>
                    <strong className="font-mono text-gray-800">{data.promptpayNumber}</strong>
                  </div>
                </div>
                
                <div className="space-y-1">
                  <span className="text-xs text-gray-400 font-bold tracking-widest uppercase">ยอดชำระสุทธิ</span>
                  <div className="text-4xl font-mono font-black text-[#d85d2f]">฿{data.total.toFixed(2)}</div>
                </div>
                <p className="text-xs text-gray-500">หลังโอนเงินสำเร็จ แคชเชียร์จะทำการปิดบิลโดยอัตโนมัติ</p>
              </div>
            ) : data.payment === "บัตร" ? (
              <div className="py-6 space-y-5">
                <div className="text-6xl animate-pulse">💳</div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-gray-800">แตะหรือรูดบัตรของคุณ</h3>
                  <p className="text-sm text-gray-500 max-w-sm mx-auto">
                    รองรับบัตรเครดิตและเดบิต Visa, Mastercard, และ UnionPay
                  </p>
                </div>
                <div className="text-3xl font-mono font-black text-[#29483a]">฿{data.total.toFixed(2)}</div>
              </div>
            ) : (
              <div className="py-6 space-y-5">
                <div className="text-6xl">💵</div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-gray-800">ชำระด้วยเงินสด</h3>
                  <p className="text-sm text-gray-500 max-w-sm mx-auto">
                    โปรดชำระเงินสดจำนวน ฿{data.total.toFixed(2)} ให้กับพนักงานแคชเชียร์
                  </p>
                </div>
                <div className="text-3xl font-mono font-black text-[#29483a]">฿{data.total.toFixed(2)}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checkout/Completed Screen Overlay */}
      {isPaid && data.receipt && (
        <div className="absolute inset-0 bg-[#29483ad9] backdrop-blur-md z-50 flex items-center justify-center p-8 animate-fade-in">
          <div className="bg-white w-[500px] rounded-3xl p-8 shadow-2xl border-4 border-[#e6d8c2] text-center space-y-6">
            <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-4xl mx-auto">
              ✓
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-black text-[#29483a]">ชำระเงินเรียบร้อยแล้ว</h2>
              <p className="text-sm text-gray-500">เลขที่รายการ: {data.receipt.sale.id}</p>
            </div>

            <div className="bg-[#fbf6ec] rounded-2xl p-6 space-y-4 border border-[#e6d8c2]">
              <div className="flex justify-between text-lg text-gray-600">
                <span>ยอดเงินทั้งสิ้น:</span>
                <span className="font-mono font-bold text-gray-800">฿{data.total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-lg text-gray-600 border-t border-[#e6d8c2] pt-3">
                <span>รับชำระ ({data.receipt.sale.payment}):</span>
                <span className="font-mono font-bold text-gray-800">฿{data.receipt.received.toFixed(2)}</span>
              </div>
              {data.receipt.change > 0 && (
                <div className="flex justify-between text-2xl text-green-700 border-t-2 border-dashed border-[#e6d8c2] pt-3">
                  <span className="font-bold">เงินทอนของคุณ:</span>
                  <span className="font-mono font-black">฿{data.receipt.change.toFixed(2)}</span>
                </div>
              )}
            </div>

            <p className="text-md font-bold text-[#78947a] animate-bounce">
              *** ขอบคุณที่ใช้บริการ ***
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

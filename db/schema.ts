import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull(),
  price: real("price").notNull(),
  stock: integer("stock").notNull().default(0),
  icon: text("icon").notNull().default("📦"),
  tone: text("tone").notNull().default("product"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const sales = sqliteTable("sales", {
  id: text("id").primaryKey(),
  cashierEmail: text("cashier_email"),
  cashierName: text("cashier_name").notNull(),
  paymentMethod: text("payment_method").notNull(),
  subtotal: real("subtotal").notNull(),
  tax: real("tax").notNull(),
  total: real("total").notNull(),
  createdAt: text("created_at").notNull(),
});

export const saleItems = sqliteTable("sale_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  saleId: text("sale_id").notNull().references(() => sales.id),
  productId: integer("product_id").notNull().references(() => products.id),
  productName: text("product_name").notNull(),
  price: real("price").notNull(),
  quantity: integer("quantity").notNull(),
});

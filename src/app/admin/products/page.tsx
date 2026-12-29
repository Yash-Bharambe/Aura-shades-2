"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Upload } from "lucide-react";
import type { Product } from "@/lib/types";

export default function AdminProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    nameEn: "",
    nameHi: "",
    sku: "",
    brand: "Aura Shades",
    frameType: "wayfarer",
    gender: "unisex",
    size: "medium",
    material: "Polycarbonate",
    lensStyle: "UV400 Polarized",
    rimType: "Full Rim",
    polarized: true,
    frameColorEn: "Matte Black",
    lensColorEn: "Smoke Grey",
    price: "599",
    mrp: "1299",
    availableStock: "20",
    imageUrl: "",
  });

  const load = async () => {
    const res = await fetch("/api/v1/admin/products", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products ?? []);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/admin/uploads", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Upload failed.");
        return;
      }
      setForm((prev) => ({ ...prev, imageUrl: data.url }));
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/v1/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        price: Number(form.price),
        mrp: Number(form.mrp),
        availableStock: Number(form.availableStock),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? "Could not save product.");
      return;
    }
    setShowForm(false);
    await load();
  };

  const handleDelete = async (productId: string) => {
    await fetch(`/api/v1/admin/products/${productId}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-500">
            {products.length} products in local catalog (changes appear immediately on /en and /hi).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          <span>{showForm ? "Close Form" : "Add Product"}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3"
        >
          <input
            required
            placeholder="Product Name (EN) *"
            value={form.nameEn}
            onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            placeholder="Product Name (HI)"
            value={form.nameHi}
            onChange={(e) => setForm({ ...form, nameHi: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            required
            placeholder="SKU Code * (e.g. AS-NEW-01)"
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm uppercase"
          />
          <input
            placeholder="Brand"
            value={form.brand}
            onChange={(e) => setForm({ ...form, brand: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <select
            value={form.frameType}
            onChange={(e) => setForm({ ...form, frameType: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
          >
            <option value="aviator">Aviator</option>
            <option value="wayfarer">Wayfarer</option>
            <option value="round">Round</option>
            <option value="cat_eye">Cat Eye</option>
            <option value="square">Square</option>
            <option value="sport">Sport</option>
          </select>
          <select
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-2.5 text-sm"
          >
            <option value="unisex">Unisex</option>
            <option value="men">Men</option>
            <option value="women">Women</option>
          </select>
          <input
            type="number"
            required
            placeholder="Selling Price (INR) *"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            type="number"
            required
            placeholder="MRP (INR) *"
            value={form.mrp}
            onChange={(e) => setForm({ ...form, mrp: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            type="number"
            placeholder="Stock Qty"
            value={form.availableStock}
            onChange={(e) => setForm({ ...form, availableStock: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            placeholder="Frame Color"
            value={form.frameColorEn}
            onChange={(e) => setForm({ ...form, frameColorEn: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <input
            placeholder="Lens Color"
            value={form.lensColorEn}
            onChange={(e) => setForm({ ...form, lensColorEn: e.target.value })}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
          />
          <label className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4" />
            <span>
              {uploading
                ? "Uploading..."
                : form.imageUrl
                ? "Image Uploaded ✓"
                : "Upload Photo (public/uploads)"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-amber-400 px-5 text-sm font-bold text-slate-950 hover:bg-amber-300 sm:col-span-3"
          >
            Save Product
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">SKU(s)</th>
              <th className="p-3">Shape</th>
              <th className="p-3">Price / MRP</th>
              <th className="p-3">Stock</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p) => {
              const totalStock = p.variants.reduce((s, v) => s + v.availableStock, 0);
              return (
                <tr key={p.productId}>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      {p.variants[0]?.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.variants[0].imageUrl}
                          alt={p.nameEn}
                          className="h-10 w-10 rounded-lg object-cover border"
                        />
                      )}
                      <div>
                        <p className="font-bold text-slate-900">{p.nameEn}</p>
                        <p className="text-xs text-slate-500">{p.brand}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 font-mono text-xs">
                    {p.variants.map((v) => v.sku).join(", ")}
                  </td>
                  <td className="p-3 capitalize text-xs">{p.frameType}</td>
                  <td className="p-3">
                    <span className="font-bold">₹{p.price}</span>{" "}
                    <span className="text-xs text-slate-400 line-through">
                      ₹{p.mrp}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        totalStock <= 10
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {totalStock}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(p.productId)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete product"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

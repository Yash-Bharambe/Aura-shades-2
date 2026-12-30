"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getVariantImages } from "@/lib/product-presentation";
import type { Product, ProductVariantImage } from "@/lib/types";

export default function AdminProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageManagerProduct, setImageManagerProduct] = useState<Product | null>(
    null
  );
  const [imageVariantId, setImageVariantId] = useState("");
  const [imageDraft, setImageDraft] = useState<ProductVariantImage[]>([]);
  const [imageDirty, setImageDirty] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [savingImages, setSavingImages] = useState(false);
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

  const openImageManager = (product: Product) => {
    if (imageDirty && !window.confirm("Discard unsaved image changes?")) return;
    const variant = product.variants[0];
    if (!variant) {
      setError("This product has no variants to attach images to.");
      return;
    }
    setError(null);
    setImageManagerProduct(product);
    setImageVariantId(variant.productVariantId);
    setImageDraft(getVariantImages(variant));
    setImageDirty(false);
  };

  const selectedImageVariant = imageManagerProduct?.variants.find(
    (variant) => variant.productVariantId === imageVariantId
  );

  const handleManagedImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0 || !selectedImageVariant) return;

    setUploadingImages(true);
    setError(null);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetch("/api/v1/admin/uploads", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (!response.ok || typeof data.url !== "string" || !data.url) {
          setError(data?.error?.message ?? `Could not upload ${file.name}.`);
          return;
        }

        setImageDraft((current) => [
          ...current,
          {
            imageId: crypto.randomUUID(),
            productVariantId: selectedImageVariant.productVariantId,
            imageUrl: data.url,
            altText: file.name.replace(/\.[^.]+$/, ""),
            sortOrder: current.length + 1,
            isPrimary: current.length === 0,
            mediaType: "image",
          },
        ]);
        setImageDirty(true);
      }
    } catch {
      setError("Image upload failed. Please try again.");
    } finally {
      setUploadingImages(false);
    }
  };

  const moveImage = (index: number, targetIndex: number) => {
    setImageDraft((current) => {
      if (targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      const [image] = next.splice(index, 1);
      next.splice(targetIndex, 0, image);
      return next.map((item, position) => ({
        ...item,
        sortOrder: position + 1,
        isPrimary: position === 0,
      }));
    });
    setImageDirty(true);
  };

  const saveImages = async () => {
    if (!imageManagerProduct || !selectedImageVariant) return;
    setSavingImages(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/admin/products/${imageManagerProduct.productId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productVariantId: selectedImageVariant.productVariantId,
            images: imageDraft.map((image, index) => ({
              ...image,
              sortOrder: index + 1,
              isPrimary: index === 0,
            })),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.product) {
        setError(data?.error?.message ?? "Could not save product images.");
        return;
      }

      const savedProduct = data.product as Product;
      setProducts((current) =>
        current.map((product) =>
          product.productId === savedProduct.productId
            ? savedProduct
            : product
        )
      );
      setImageManagerProduct(savedProduct);
      const savedVariant = savedProduct.variants.find(
        (variant) => variant.productVariantId === selectedImageVariant.productVariantId
      );
      setImageDraft(savedVariant ? getVariantImages(savedVariant) : []);
      setImageDirty(false);
    } catch {
      setError("Could not save product images. Please try again.");
    } finally {
      setSavingImages(false);
    }
  };

  const closeImageManager = () => {
    if (imageDirty && !window.confirm("Discard unsaved image changes?")) return;
    setImageManagerProduct(null);
    setImageDraft([]);
    setImageDirty(false);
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

      {imageManagerProduct && selectedImageVariant && (
        <section
          aria-labelledby="product-images-heading"
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="product-images-heading"
                className="text-lg font-bold text-slate-900"
              >
                Manage product images
              </h2>
              <p className="text-sm text-slate-500">
                {imageManagerProduct.nameEn} · first image is the cover; order
                is used by the storefront gallery.
              </p>
            </div>
            <button
              type="button"
              onClick={closeImageManager}
              disabled={uploadingImages || savingImages}
              aria-label="Close image manager"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {imageManagerProduct.variants.length > 1 ? (
            <label className="block max-w-md text-sm font-semibold text-slate-700">
              Variant
              <select
                value={imageVariantId}
                disabled={uploadingImages || savingImages}
                onChange={(event) => {
                  if (
                    imageDirty &&
                    !window.confirm("Discard unsaved image changes?")
                  ) {
                    return;
                  }
                  const nextVariant = imageManagerProduct.variants.find(
                    (variant) =>
                      variant.productVariantId === event.target.value
                  );
                  if (!nextVariant) return;
                  setImageVariantId(nextVariant.productVariantId);
                  setImageDraft(getVariantImages(nextVariant));
                  setImageDirty(false);
                  setError(null);
                }}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal"
              >
                {imageManagerProduct.variants.map((variant) => (
                  <option
                    key={variant.productVariantId}
                    value={variant.productVariantId}
                  >
                    {variant.variantLabel} ({variant.sku})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-sm text-slate-600">
              Variant: {selectedImageVariant.variantLabel} (
              {selectedImageVariant.sku})
            </p>
          )}

          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4" />
            {uploadingImages ? "Uploading images..." : "Add images"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={uploadingImages || savingImages}
              onChange={handleManagedImageUpload}
              className="hidden"
            />
          </label>

          {imageDraft.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
              No images yet. Upload one or more photos to create this
              variant&apos;s gallery.
            </p>
          ) : (
            <ol className="space-y-2">
              {imageDraft.map((image, index) => (
                <li
                  key={image.imageId}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.imageUrl}
                    alt={image.altText ?? ""}
                    className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-700">
                      Image {index + 1}
                      {index === 0 ? " · Cover" : ""}
                    </p>
                    <input
                      value={image.altText ?? ""}
                      maxLength={255}
                      aria-label={`Alt text for image ${index + 1}`}
                      placeholder="Describe this image"
                      onChange={(event) => {
                        setImageDraft((current) =>
                          current.map((item) =>
                            item.imageId === image.imageId
                              ? { ...item, altText: event.target.value }
                              : item
                          )
                        );
                        setImageDirty(true);
                      }}
                      className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-300 px-2 text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveImage(index, index - 1)}
                      disabled={index === 0 || savingImages || uploadingImages}
                      aria-label={`Move image ${index + 1} up`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveImage(index, index + 1)}
                      disabled={
                        index === imageDraft.length - 1 ||
                        savingImages ||
                        uploadingImages
                      }
                      aria-label={`Move image ${index + 1} down`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveImage(index, 0)}
                      disabled={index === 0 || savingImages || uploadingImages}
                      aria-label={`Make image ${index + 1} the cover`}
                      title="Make cover"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-amber-600 hover:bg-amber-50 disabled:opacity-40"
                    >
                      <Star className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImageDraft((current) =>
                          current
                            .filter((item) => item.imageId !== image.imageId)
                            .map((item, position) => ({
                              ...item,
                              sortOrder: position + 1,
                              isPrimary: position === 0,
                            }))
                        );
                        setImageDirty(true);
                      }}
                      disabled={savingImages || uploadingImages}
                      aria-label={`Remove image ${index + 1}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveImages}
              disabled={!imageDirty || savingImages || uploadingImages}
              className="min-h-[42px] rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingImages ? "Saving..." : "Save image order"}
            </button>
          </div>
        </section>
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
              const productImage = p.variants
                .map((variant) => getVariantImages(variant)[0])
                .find(Boolean);
              return (
                <tr key={p.productId}>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      {productImage && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={productImage.imageUrl}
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
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openImageManager(p)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Manage images for ${p.nameEn}`}
                        title="Manage images"
                      >
                        <ImagePlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.productId)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Delete product"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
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

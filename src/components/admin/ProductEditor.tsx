"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  GripVertical,
  ImagePlus,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import { HindiTranslationField } from "@/components/admin/HindiTranslationField";
import {
  FRAME_SHAPES,
  GENDERS,
  VARIANT_SIZES,
  hasValidationErrors,
  validateProductInput,
  type EditorImageInput,
  type EditorProductInput,
  type EditorVariantInput,
  type ProductValidationErrors,
} from "@/lib/admin/product-validation";
import type { Category, Product } from "@/lib/types";

interface ProductEditorProps {
  mode: "create" | "edit";
  initialProduct?: Product | null;
}

function makeEmptyVariant(): EditorVariantInput {
  return {
    productVariantId: `var-${crypto.randomUUID().slice(0, 8)}`,
    sku: "",
    frameColorEn: "",
    frameColorHi: "",
    lensColorEn: "",
    lensColorHi: "",
    size: "",
    price: "",
    mrp: "",
    availableStock: "",
    isAvailable: true,
    modelNum: "",
    images: [],
  };
}

function makeEmptyProduct(): EditorProductInput {
  return {
    status: "draft",
    nameEn: "",
    nameHi: "",
    brand: "",
    frameType: "",
    gender: "",
    descriptionEn: "",
    descriptionHi: "",
    categorySlugs: [],
    polarized: false,
    isFeatured: false,
    material: "",
    lensStyle: "",
    rimType: "",
    variants: [makeEmptyVariant()],
  };
}

function productToEditor(p: Product): EditorProductInput {
  return {
    productId: p.productId,
    status: p.status,
    nameEn: p.nameEn ?? "",
    nameHi: p.nameHi ?? "",
    brand: p.brand ?? "",
    frameType: p.frameType ?? "",
    gender: p.gender ?? "",
    descriptionEn: p.descriptionEn ?? "",
    descriptionHi: p.descriptionHi ?? "",
    categorySlugs: Array.isArray(p.categorySlugs) ? p.categorySlugs : [],
    polarized: Boolean(p.polarized),
    isFeatured: Boolean(p.isFeatured),
    material: p.material ?? "",
    lensStyle: p.lensStyle ?? "",
    rimType: p.rimType ?? "",
    variants: (p.variants ?? []).map((v) => ({
      productVariantId: v.productVariantId,
      sku: v.sku ?? "",
      frameColorEn: v.frameColorEn ?? "",
      frameColorHi: v.frameColorHi ?? "",
      lensColorEn: v.lensColorEn ?? "",
      lensColorHi: v.lensColorHi ?? "",
      size: v.size ?? "",
      price:
        v.priceOverride !== null && v.priceOverride !== undefined
          ? String(v.priceOverride)
          : p.price > 0
          ? String(p.price)
          : "",
      mrp:
        v.mrpOverride !== null && v.mrpOverride !== undefined
          ? String(v.mrpOverride)
          : p.mrp > 0
          ? String(p.mrp)
          : "",
      availableStock:
        v.availableStock !== undefined && v.availableStock !== null
          ? String(v.availableStock)
          : "",
      isAvailable: v.isAvailable !== false,
      modelNum: v.modelNum ?? "",
      images: (v.images ?? []).map((img, i) => ({
        imageId: img.imageId,
        imageUrl: img.imageUrl,
        blobPath: img.blobPath ?? null,
        altText: img.altText ?? "",
        sortOrder: i + 1,
        isPrimary: i === 0,
      })),
    })),
  };
}

export function ProductEditor({ mode, initialProduct }: ProductEditorProps) {
  const router = useRouter();
  const initialSnapshotObj = useMemo(
    () => (initialProduct ? productToEditor(initialProduct) : makeEmptyProduct()),
    [initialProduct]
  );

  const [form, setForm] = useState<EditorProductInput>(initialSnapshotObj);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify(initialSnapshotObj)
  );
  const [savedProduct, setSavedProduct] = useState<Product | null>(
    initialProduct ?? null
  );
  const [langTab, setLangTab] = useState<"en" | "hi">("en");
  const [errors, setErrors] = useState<ProductValidationErrors>({
    variantErrors: {},
  });
  const [formMessage, setFormMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [savingAction, setSavingAction] = useState<"draft" | "publish" | null>(
    null
  );
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(
    null
  );
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const [dragState, setDragState] = useState<{
    variantId: string;
    fromIndex: number;
  } | null>(null);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [availableCategories, setAvailableCategories] = useState<Category[]>([]);

  useEffect(() => {
    fetch("/api/v1/admin/categories", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { categories: [] }))
      .then((data) => setAvailableCategories(data.categories ?? []))
      .catch(() => {});
  }, []);

  const currentSnapshot = useMemo(() => JSON.stringify(form), [form]);
  const isDirty = currentSnapshot !== savedSnapshot;
  const isEditMode = mode === "edit" || Boolean(savedProduct);

  // Sync if initialProduct changes
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (initialProduct) {
      const next = productToEditor(initialProduct);
      setForm(next);
      setSavedSnapshot(JSON.stringify(next));
      setSavedProduct(initialProduct);
    }
  }, [initialProduct]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  const confirmLeave = (href: string) => {
    if (
      isDirty &&
      !window.confirm("You have unsaved changes. Leave without saving?")
    ) {
      return;
    }
    router.push(href);
  };

  const updateVariant = (
    variantId: string,
    patch: Partial<EditorVariantInput>
  ) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) =>
        v.productVariantId === variantId ? { ...v, ...patch } : v
      ),
    }));
  };

  const addVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [...prev.variants, makeEmptyVariant()],
    }));
  };

  const duplicateVariant = (source: EditorVariantInput) => {
    const copy: EditorVariantInput = {
      ...source,
      productVariantId: `var-${crypto.randomUUID().slice(0, 8)}`,
      sku: "",
      availableStock: "",
      images: [],
    };
    setForm((prev) => {
      const idx = prev.variants.findIndex(
        (v) => v.productVariantId === source.productVariantId
      );
      const next = [...prev.variants];
      next.splice(idx + 1, 0, copy);
      return { ...prev, variants: next };
    });
  };

  const removeVariant = (variantId: string) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((v) => v.productVariantId !== variantId),
    }));
  };

  const handlePhotoUpload = async (
    variantId: string,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0) return;

    setUploadingVariantId(variantId);
    setUploadErrors((prev) => {
      const next = { ...prev };
      delete next[variantId];
      return next;
    });

    try {
      const uploaded: EditorImageInput[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/v1/admin/uploads", {
          method: "POST",
          body: fd,
        });
        const data = await res.json();
        if (!res.ok || !data.url) {
          setUploadErrors((prev) => ({
            ...prev,
            [variantId]:
              data?.error?.message ?? `Failed to upload "${file.name}".`,
          }));
          return;
        }
        uploaded.push({
          imageId: crypto.randomUUID(),
          imageUrl: data.url,
          blobPath: data.blobPath ?? null,
          altText: file.name.replace(/\.[^.]+$/, ""),
          sortOrder: 0,
          isPrimary: false,
        });
      }

      setForm((prev) => ({
        ...prev,
        variants: prev.variants.map((v) => {
          if (v.productVariantId !== variantId) return v;
          const merged = [...v.images, ...uploaded].map((img, i) => ({
            ...img,
            sortOrder: i + 1,
            isPrimary: i === 0,
          }));
          return { ...v, images: merged };
        }),
      }));
    } catch {
      setUploadErrors((prev) => ({
        ...prev,
        [variantId]: "Upload failed due to a network error. Please try again.",
      }));
    } finally {
      setUploadingVariantId(null);
    }
  };

  const reorderImage = (variantId: string, fromIdx: number, toIdx: number) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => {
        if (v.productVariantId !== variantId) return v;
        if (toIdx < 0 || toIdx >= v.images.length || fromIdx === toIdx) return v;
        const next = [...v.images];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return {
          ...v,
          images: next.map((img, i) => ({
            ...img,
            sortOrder: i + 1,
            isPrimary: i === 0,
          })),
        };
      }),
    }));
  };

  const removeImage = (variantId: string, imageId: string) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => {
        if (v.productVariantId !== variantId) return v;
        const next = v.images
          .filter((img) => img.imageId !== imageId)
          .map((img, i) => ({
            ...img,
            sortOrder: i + 1,
            isPrimary: i === 0,
          }));
        return { ...v, images: next };
      }),
    }));
  };

  const handleDiscard = () => {
    const restored = JSON.parse(savedSnapshot) as EditorProductInput;
    setForm(restored);
    setErrors({ variantErrors: {} });
    setFormMessage(null);
  };

  const handleSave = async (action: "draft" | "publish") => {
    setFormMessage(null);
    const localErrors = validateProductInput(
      form,
      action,
      [],
      savedProduct?.productId
    );
    if (hasValidationErrors(localErrors)) {
      setErrors(localErrors);
      setFormMessage({
        type: "error",
        text: "Please fix the highlighted fields before saving.",
      });
      return;
    }

    setErrors({ variantErrors: {} });
    setSavingAction(action);

    try {
      const targetId = savedProduct?.productId;
      const endpoint = targetId
        ? `/api/v1/admin/products/${targetId}`
        : "/api/v1/admin/products";
      const method = targetId ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          mode: action,
          status: action === "publish" ? "active" : "draft",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.error?.fieldErrors) {
          setErrors(data.error.fieldErrors);
        }
        setFormMessage({
          type: "error",
          text:
            data?.error?.message ??
            "Could not save product. Your entered values have been kept.",
        });
        return;
      }

      const persisted = data.product as Product;
      const nextEditorState = productToEditor(persisted);
      setSavedProduct(persisted);
      setForm(nextEditorState);
      setSavedSnapshot(JSON.stringify(nextEditorState));
      setErrors({ variantErrors: {} });
      setFormMessage({
        type: "success",
        text:
          action === "publish"
            ? "Product published successfully."
            : "Draft saved successfully.",
      });

      // Stay on editor; if created from /new, update URL silently to /edit
      if (!targetId && typeof window !== "undefined") {
        window.history.replaceState(
          null,
          "",
          `/admin/products/${persisted.productId}/edit`
        );
      }
    } catch {
      setFormMessage({
        type: "error",
        text: "Network error while saving. Your entered values have been kept.",
      });
    } finally {
      setSavingAction(null);
    }
  };

  const handleArchiveToggle = async () => {
    if (!savedProduct) return;
    const isArchived = savedProduct.status === "archived";
    const endpoint = isArchived
      ? `/api/v1/admin/products/${savedProduct.productId}/restore`
      : `/api/v1/admin/products/${savedProduct.productId}/archive`;

    const res = await fetch(endpoint, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setFormMessage({
        type: "error",
        text: data?.error?.message ?? "Could not update status.",
      });
      return;
    }

    const updated = data.product as Product;
    const nextState = productToEditor(updated);
    setSavedProduct(updated);
    setForm(nextState);
    setSavedSnapshot(JSON.stringify(nextState));
    setArchiveConfirmOpen(false);
    setFormMessage({
      type: "success",
      text: isArchived
        ? "Product restored as Draft."
        : "Product archived and hidden from store.",
    });
  };

  const statusBadge =
    form.status === "active"
      ? "bg-emerald-100 text-emerald-800"
      : form.status === "archived"
      ? "bg-slate-200 text-slate-700"
      : "bg-amber-100 text-amber-900";

  return (
    <div className="space-y-6 pb-28">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => confirmLeave("/admin/products")}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to products</span>
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-950">
              {isEditMode ? "Edit product" : "Add product"}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${statusBadge}`}
            >
              {form.status === "active" ? "Active" : form.status}
            </span>
          </div>
        </div>

        {savedProduct && (
          <div className="flex flex-wrap items-center gap-2">
            {savedProduct.status === "active" && (
              <Link
                href={`/en/products/${savedProduct.slug}`}
                target="_blank"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View in store</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() =>
                savedProduct.status === "archived"
                  ? handleArchiveToggle()
                  : setArchiveConfirmOpen(true)
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {savedProduct.status === "archived" ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {formMessage && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            formMessage.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {formMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{formMessage.text}</span>
          </div>

          {formMessage.type === "success" && savedProduct && (
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              {savedProduct.status === "active" && (
                <Link
                  href={`/en/products/${savedProduct.slug}`}
                  target="_blank"
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-600"
                >
                  View in store
                </Link>
              )}
              <Link
                href="/admin/products/new"
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-emerald-800 hover:bg-emerald-100"
              >
                Add another
              </Link>
              <button
                type="button"
                onClick={() => confirmLeave("/admin/products")}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-emerald-800 hover:bg-emerald-100"
              >
                Back to products
              </button>
            </div>
          )}
        </div>
      )}

      {/* Section 1: Basic Details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-950">Basic details</h2>
            <p className="text-xs text-slate-500">
              English name is required. Hindi values fall back to English if left blank.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Language tabs"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={langTab === "en"}
              onClick={() => setLangTab("en")}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-bold transition ${
                langTab === "en"
                  ? "bg-slate-950 text-amber-400"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              English (EN)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={langTab === "hi"}
              onClick={() => setLangTab("hi")}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-bold transition ${
                langTab === "hi"
                  ? "bg-slate-950 text-amber-400"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              हिन्दी (HI)
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-5">
          {langTab === "en" ? (
            <div className="grid gap-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold text-slate-800">
                  Product name (English) <span className="text-rose-600">*</span>
                </span>
                <input
                  value={form.nameEn}
                  onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                  placeholder="e.g., Classic Metal Aviator"
                  className={`min-h-[44px] w-full rounded-xl border px-3 text-sm outline-none focus:border-slate-900 ${
                    errors.nameEn ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                  }`}
                />
                {errors.nameEn && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {errors.nameEn}
                  </p>
                )}
              </label>

              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold text-slate-800">
                  Description (English)
                </span>
                <textarea
                  rows={3}
                  value={form.descriptionEn}
                  onChange={(e) =>
                    setForm({ ...form, descriptionEn: e.target.value })
                  }
                  placeholder="Describe UV protection, comfort, and best occasions..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-slate-900"
                />
              </label>
            </div>
          ) : (
            <div className="grid gap-4">
              <HindiTranslationField
                label="Product name (Hindi)"
                englishText={form.nameEn}
                value={form.nameHi}
                onChange={(nameHi) => setForm((prev) => ({ ...prev, nameHi }))}
                placeholder="जैसे: क्लासिक मेटल एविएटर"
                labelClassName="block text-sm"
                inputClassName="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
              />
              <HindiTranslationField
                label="Description (Hindi)"
                englishText={form.descriptionEn}
                value={form.descriptionHi}
                onChange={(descriptionHi) =>
                  setForm((prev) => ({ ...prev, descriptionHi }))
                }
                placeholder="धूप से सुरक्षा और फिट के बारे में लिखें..."
                multiline
                rows={3}
                labelClassName="block text-sm"
                inputClassName="w-full rounded-xl border border-slate-300 p-3 text-sm outline-none focus:border-slate-900"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Brand
              </span>
              <input
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g., Aura Shades"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Frame shape
              </span>
              <select
                value={form.frameType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    frameType: e.target.value as EditorProductInput["frameType"],
                  })
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
              >
                <option value="">Select shape</option>
                {FRAME_SHAPES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Gender
              </span>
              <select
                value={form.gender}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gender: e.target.value as EditorProductInput["gender"],
                  })
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
              >
                <option value="">Select gender</option>
                {GENDERS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Material
              </span>
              <input
                value={form.material}
                onChange={(e) => setForm({ ...form, material: e.target.value })}
                placeholder="e.g., Metal Alloy, TR90"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Lens style
              </span>
              <input
                value={form.lensStyle}
                onChange={(e) => setForm({ ...form, lensStyle: e.target.value })}
                placeholder="e.g., UV400 Polarized"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block font-semibold text-slate-800">
                Rim type
              </span>
              <input
                value={form.rimType}
                onChange={(e) => setForm({ ...form, rimType: e.target.value })}
                placeholder="e.g., Full Rim, Half Rim"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.polarized}
                onChange={(e) =>
                  setForm({ ...form, polarized: e.target.checked })
                }
                className="h-4 w-4 accent-slate-950"
              />
              <span>Polarized lenses</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) =>
                  setForm({ ...form, isFeatured: e.target.checked })
                }
                className="h-4 w-4 accent-amber-500"
              />
              <span>Featured on homepage</span>
            </label>
          </div>

          {availableCategories.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <span className="mb-2 block text-xs font-semibold text-slate-800">
                Categories (assign one or more)
              </span>
              <div className="flex flex-wrap gap-2">
                {availableCategories.map((cat) => {
                  const selected = (form.categorySlugs ?? []).includes(cat.slug);
                  return (
                    <label
                      key={cat.categoryId}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? "border-slate-950 bg-slate-950 text-amber-400"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          const current = form.categorySlugs ?? [];
                          const next = e.target.checked
                            ? Array.from(new Set([...current, cat.slug]))
                            : current.filter((s) => s !== cat.slug);
                          setForm({ ...form, categorySlugs: next });
                        }}
                        className="sr-only"
                      />
                      <span>{cat.nameEn}</span>
                      {!cat.isActive && (
                        <span className="text-[10px] opacity-75">(inactive)</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Variants & Per-Variant Photos */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Variants ({form.variants.length})
            </h2>
            <p className="text-xs text-slate-500">
              Each variant has its own SKU, colors, size, price, stock, and photo gallery.
            </p>
          </div>

          <button
            type="button"
            onClick={addVariant}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>Add variant</span>
          </button>
        </div>

        {errors.variants && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {errors.variants}
          </div>
        )}

        {form.variants.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No variants added yet. Click &ldquo;Add variant&rdquo; to create one.
          </div>
        ) : (
          form.variants.map((variant, vIdx) => {
            const ve = errors.variantErrors[variant.productVariantId] ?? {};
            const isUploadingThis = uploadingVariantId === variant.productVariantId;
            const uploadErr = uploadErrors[variant.productVariantId];

            return (
              <div
                key={variant.productVariantId}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5"
              >
                {/* Variant Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <h3 className="text-sm font-bold text-slate-950">
                      Variant {vIdx + 1}
                      {variant.sku ? ` · ${variant.sku.toUpperCase()}` : ""}
                    </h3>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={variant.isAvailable}
                        onChange={(e) =>
                          updateVariant(variant.productVariantId, {
                            isAvailable: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>{variant.isAvailable ? "Active" : "Inactive"}</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => duplicateVariant(variant)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      disabled={form.variants.length <= 1}
                      onClick={() => removeVariant(variant.productVariantId)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                {/* Variant Fields */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      SKU (unique) *
                    </span>
                    <input
                      value={variant.sku}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          sku: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="e.g., AS-AV-GLD-01"
                      className={`min-h-[42px] w-full rounded-xl border px-3 font-mono text-sm uppercase outline-none focus:border-slate-900 ${
                        ve.sku ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {ve.sku && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {ve.sku}
                      </p>
                    )}
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Frame colour
                    </span>
                    <input
                      value={variant.frameColorEn}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          frameColorEn: e.target.value,
                        })
                      }
                      placeholder="e.g., Matte Black"
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
                    />
                  </label>
                  <HindiTranslationField
                    key={`${variant.productVariantId}-frame-color-hi`}
                    label="Frame colour (Hindi)"
                    englishText={variant.frameColorEn}
                    value={variant.frameColorHi}
                    onChange={(frameColorHi) =>
                      updateVariant(variant.productVariantId, { frameColorHi })
                    }
                    placeholder="जैसे: मैट ब्लैक"
                    labelClassName="block text-xs"
                    inputClassName="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
                  />

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Lens colour
                    </span>
                    <input
                      value={variant.lensColorEn}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          lensColorEn: e.target.value,
                        })
                      }
                      placeholder="e.g., Dark Green"
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
                    />
                  </label>
                  <HindiTranslationField
                    key={`${variant.productVariantId}-lens-color-hi`}
                    label="Lens colour (Hindi)"
                    englishText={variant.lensColorEn}
                    value={variant.lensColorHi}
                    onChange={(lensColorHi) =>
                      updateVariant(variant.productVariantId, { lensColorHi })
                    }
                    placeholder="जैसे: गहरा हरा"
                    labelClassName="block text-xs"
                    inputClassName="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
                  />

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Size
                    </span>
                    <select
                      value={variant.size}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          size: e.target.value as EditorVariantInput["size"],
                        })
                      }
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-slate-900"
                    >
                      <option value="">Select size</option>
                      {VARIANT_SIZES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Selling price (₹) *
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={variant.price}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          price: e.target.value,
                        })
                      }
                      placeholder="e.g., 599"
                      className={`min-h-[42px] w-full rounded-xl border px-3 text-sm outline-none focus:border-slate-900 ${
                        ve.price ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {ve.price && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {ve.price}
                      </p>
                    )}
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      MRP (₹) *
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={variant.mrp}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          mrp: e.target.value,
                        })
                      }
                      placeholder="e.g., 1299"
                      className={`min-h-[42px] w-full rounded-xl border px-3 text-sm outline-none focus:border-slate-900 ${
                        ve.mrp ? "border-rose-500 bg-rose-50/40" : "border-slate-300"
                      }`}
                    />
                    {ve.mrp && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {ve.mrp}
                      </p>
                    )}
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Stock quantity *
                    </span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={variant.availableStock}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          availableStock: e.target.value,
                        })
                      }
                      placeholder="e.g., 25"
                      className={`min-h-[42px] w-full rounded-xl border px-3 text-sm outline-none focus:border-slate-900 ${
                        ve.availableStock
                          ? "border-rose-500 bg-rose-50/40"
                          : "border-slate-300"
                      }`}
                    />
                    {ve.availableStock && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        {ve.availableStock}
                      </p>
                    )}
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-semibold text-slate-800">
                      Model number
                    </span>
                    <input
                      value={variant.modelNum}
                      onChange={(e) =>
                        updateVariant(variant.productVariantId, {
                          modelNum: e.target.value,
                        })
                      }
                      placeholder="e.g., RB3025"
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-slate-900"
                    />
                  </label>
                </div>

                {/* Per-Variant Photos */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Variant photos ({variant.images.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Stored locally in public/uploads/products. Drag or use arrows to reorder — first photo is the cover.
                      </p>
                    </div>

                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-bold text-amber-400 hover:bg-slate-800">
                      <ImagePlus className="h-4 w-4" />
                      <span>
                        {isUploadingThis ? "Uploading..." : "Upload photos"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={isUploadingThis}
                        onChange={(e) =>
                          handlePhotoUpload(variant.productVariantId, e)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploadErr && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{uploadErr}</span>
                    </div>
                  )}

                  {ve.images && (
                    <p className="text-xs font-medium text-rose-600">
                      {ve.images}
                    </p>
                  )}

                  {variant.images.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                      No photos yet for this variant.
                    </p>
                  ) : (
                    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {variant.images.map((img, idx) => (
                        <li
                          key={img.imageId}
                          draggable
                          onDragStart={() =>
                            setDragState({
                              variantId: variant.productVariantId,
                              fromIndex: idx,
                            })
                          }
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (
                              dragState &&
                              dragState.variantId === variant.productVariantId
                            ) {
                              reorderImage(
                                variant.productVariantId,
                                dragState.fromIndex,
                                idx
                              );
                            }
                            setDragState(null);
                          }}
                          className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2.5"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.imageUrl}
                              alt={img.altText || `Variant photo ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                            {idx === 0 && (
                              <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                                Cover
                              </span>
                            )}
                            <span className="absolute right-2 top-2 rounded bg-slate-900/70 p-1 text-white">
                              <GripVertical className="h-3.5 w-3.5" />
                            </span>
                          </div>

                          <input
                            value={img.altText}
                            onChange={(e) =>
                              updateVariant(variant.productVariantId, {
                                images: variant.images.map((item) =>
                                  item.imageId === img.imageId
                                    ? { ...item, altText: e.target.value }
                                    : item
                                ),
                              })
                            }
                            placeholder="Alt text (optional)"
                            aria-label={`Alt text for photo ${idx + 1}`}
                            className="min-h-[34px] w-full rounded-lg border border-slate-200 px-2 text-xs"
                          />

                          <div className="flex items-center justify-between gap-1">
                            <div className="flex gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  reorderImage(
                                    variant.productVariantId,
                                    idx,
                                    idx - 1
                                  )
                                }
                                aria-label={`Move photo ${idx + 1} earlier`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === variant.images.length - 1}
                                onClick={() =>
                                  reorderImage(
                                    variant.productVariantId,
                                    idx,
                                    idx + 1
                                  )
                                }
                                aria-label={`Move photo ${idx + 1} later`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-35"
                              >
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  reorderImage(variant.productVariantId, idx, 0)
                                }
                                aria-label={`Set photo ${idx + 1} as cover`}
                                title="Set as cover"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-amber-600 hover:bg-amber-50 disabled:opacity-35"
                              >
                                <Star className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                removeImage(variant.productVariantId, img.imageId)
                              }
                              aria-label={`Remove photo ${idx + 1}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Sticky Save Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-slate-950/95 px-4 py-3 text-white backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            {isDirty ? (
              <span className="font-semibold text-amber-300">
                Unsaved changes
              </span>
            ) : (
              <span className="text-slate-400">All changes saved</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <button
                type="button"
                disabled={savingAction !== null}
                onClick={handleDiscard}
                className="min-h-[42px] rounded-xl border border-slate-600 px-4 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Discard
              </button>
            )}

            {isEditMode ? (
              <>
                <button
                  type="button"
                  disabled={!isDirty || savingAction !== null}
                  onClick={() =>
                    handleSave(
                      form.status === "active" ? "publish" : "draft"
                    )
                  }
                  className="min-h-[42px] rounded-xl bg-amber-400 px-5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {savingAction ? "Saving..." : "Save changes"}
                </button>
                {form.status !== "active" && (
                  <button
                    type="button"
                    disabled={savingAction !== null}
                    onClick={() => handleSave("publish")}
                    className="min-h-[42px] rounded-xl bg-emerald-500 px-5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
                  >
                    {savingAction === "publish" ? "Publishing..." : "Publish"}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={savingAction !== null}
                  onClick={() => handleSave("draft")}
                  className="min-h-[42px] rounded-xl border border-slate-500 bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {savingAction === "draft" ? "Saving..." : "Save draft"}
                </button>
                <button
                  type="button"
                  disabled={savingAction !== null}
                  onClick={() => handleSave("publish")}
                  className="min-h-[42px] rounded-xl bg-amber-400 px-5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  {savingAction === "publish" ? "Publishing..." : "Publish"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Archive Confirm Modal */}
      {archiveConfirmOpen && savedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-950">
              Archive &ldquo;{savedProduct.nameEn}&rdquo;?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This hides the product from the storefront while keeping all past
              order history intact. You can restore it anytime.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveConfirmOpen(false)}
                className="min-h-[42px] rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleArchiveToggle}
                className="min-h-[42px] rounded-xl bg-slate-950 px-4 text-xs font-bold text-amber-400 hover:bg-slate-800"
              >
                Archive product
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

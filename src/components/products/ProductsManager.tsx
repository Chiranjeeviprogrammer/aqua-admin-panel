"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getFirebaseClient } from "@/lib/firebase/client";
import type { Product, ProductCategory } from "@/types/firestore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const PAGE_SIZE = 12;

const CATEGORIES: ProductCategory[] = [
  "Purifiers",
  "Dispensers",
  "Pumps",
  "Filters",
  "Spares",
];

interface ProductDraft {
  retailPrice: string;
  wholesalePrice: string;
  stock: string;
}

/**
 * Product Catalog Manager (`/products`) with live Firestore `onSnapshot`,
 * inline price/stock editing, active toggle, and Cloudinary unsigned image upload.
 */
export function ProductsManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getFirebaseClient())
  );
  const [error, setError] = useState<string | null>(() =>
    getFirebaseClient()
      ? null
      : "Firebase is not configured. Please check .env.local."
  );
  const [retryKey, setRetryKey] = useState(0);

  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | "all">(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, ProductDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Add Product Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<ProductCategory>("Purifiers");
  const [newDescription, setNewDescription] = useState("");
  const [newRetailPrice, setNewRetailPrice] = useState("");
  const [newWholesalePrice, setNewWholesalePrice] = useState("");
  const [newStock, setNewStock] = useState("10");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [creatingProduct, setCreatingProduct] = useState(false);

  useEffect(() => {
    const services = getFirebaseClient();
    if (!services) return;

    const q = query(
      collection(services.db, "products"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Product[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<Product, "id">),
          id: d.id,
        }));
        setProducts(list);
        setLoading(false);
      },
      (err) => {
        console.error("Products onSnapshot error:", err);
        setError(err.message || "Failed to load products.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [retryKey]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (p.name ?? "").toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const getDraft = (p: Product): ProductDraft => {
    return (
      drafts[p.id] ?? {
        retailPrice: String(p.retailPrice ?? 0),
        wholesalePrice: String(p.wholesalePrice ?? 0),
        stock: String(p.stock ?? 0),
      }
    );
  };

  const updateDraftField = (
    p: Product,
    field: keyof ProductDraft,
    value: string
  ) => {
    const current = getDraft(p);
    setDrafts((prev) => ({
      ...prev,
      [p.id]: {
        ...current,
        [field]: value,
      },
    }));
  };

  const handleSaveRow = async (product: Product) => {
    const services = getFirebaseClient();
    if (!services) return;
    const draft = getDraft(product);

    const retailPrice = Number(draft.retailPrice);
    const wholesalePrice = Number(draft.wholesalePrice);
    const stock = Number(draft.stock);

    if (
      !Number.isFinite(retailPrice) ||
      !Number.isFinite(wholesalePrice) ||
      !Number.isFinite(stock)
    ) {
      toast.error("Please enter valid numbers for price and stock.");
      return;
    }

    setSavingId(product.id);
    try {
      await updateDoc(doc(services.db, "products", product.id), {
        retailPrice,
        wholesalePrice,
        stock,
      });
      toast.success(`Updated "${product.name}"`);
    } catch (err) {
      console.error("Failed to update product:", err);
      toast.error("Failed to update product.");
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (product: Product) => {
    const services = getFirebaseClient();
    if (!services) return;

    setSavingId(product.id);
    try {
      await updateDoc(doc(services.db, "products", product.id), {
        isActive: !product.isActive,
      });
      toast.success(
        `"${product.name}" ${!product.isActive ? "activated" : "deactivated"}.`
      );
    } catch (err) {
      console.error("Failed to toggle product active:", err);
      toast.error("Failed to update product visibility.");
    } finally {
      setSavingId(null);
    }
  };

  const handleCloudinaryUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

    if (!cloudName || !uploadPreset) {
      toast.error(
        "Cloudinary env vars (NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME / UPLOAD_PRESET) are missing."
      );
      return;
    }

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("upload_preset", uploadPreset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        { method: "POST", body: formData }
      );
      if (!res.ok) {
        throw new Error("Cloudinary upload failed");
      }
      const data = (await res.json()) as { secure_url?: string };
      if (!data.secure_url) {
        throw new Error("No secure_url returned from Cloudinary");
      }
      setNewImageUrl(data.secure_url);
      toast.success("Image uploaded to Cloudinary");
    } catch (err) {
      console.error("Cloudinary upload error:", err);
      toast.error("Image upload failed. Check Cloudinary preset.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const services = getFirebaseClient();
    if (!services) return;

    if (!newName.trim()) {
      toast.error("Product name is required.");
      return;
    }

    setCreatingProduct(true);
    try {
      await addDoc(collection(services.db, "products"), {
        name: newName.trim(),
        category: newCategory,
        description: newDescription.trim(),
        retailPrice: Number(newRetailPrice) || 0,
        wholesalePrice: Number(newWholesalePrice) || 0,
        stock: Number(newStock) || 0,
        imageUrl: newImageUrl.trim(),
        rating: 5,
        isActive: true,
        createdAt: serverTimestamp(),
      });

      toast.success(`Product "${newName.trim()}" added.`);
      setShowAddModal(false);
      setNewName("");
      setNewDescription("");
      setNewRetailPrice("");
      setNewWholesalePrice("");
      setNewStock("10");
      setNewImageUrl("");
    } catch (err) {
      console.error("Failed to create product:", err);
      toast.error("Failed to create product.");
    } finally {
      setCreatingProduct(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Package className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>Products Catalog</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {filteredProducts.length} of {products.length} products
                </p>
              </div>
            </div>

            <Button onClick={() => setShowAddModal(true)} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <select
              aria-label="Filter by product category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as ProductCategory | "all")
              }
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-3">
              <AlertCircle className="h-7 w-7 text-destructive" />
              <p className="text-sm font-semibold">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setRetryKey((k) => k + 1);
                }}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-2">
              <Package className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">
                No products found
              </p>
              <p className="text-xs text-muted-foreground">
                Click &quot;Add Product&quot; to create your first water purifier item.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="sticky top-0 bg-muted/95 border-y border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Retail (₹)</th>
                    <th className="py-3 px-4">Wholesale (₹)</th>
                    <th className="py-3 px-4">Stock</th>
                    <th className="py-3 px-4">Active</th>
                    <th className="py-3 px-4 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedProducts.map((product) => {
                    const draft = getDraft(product);
                    const isSaving = savingId === product.id;

                    return (
                      <tr
                        key={product.id}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {product.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-10 w-10 rounded-lg object-cover border border-border shrink-0 bg-muted"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate max-w-[200px]">
                                {product.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge variant="teal">{product.category}</Badge>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="number"
                            value={draft.retailPrice}
                            onChange={(e) =>
                              updateDraftField(
                                product,
                                "retailPrice",
                                e.target.value
                              )
                            }
                            className="h-8 w-24 rounded-md border border-input bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="number"
                            value={draft.wholesalePrice}
                            onChange={(e) =>
                              updateDraftField(
                                product,
                                "wholesalePrice",
                                e.target.value
                              )
                            }
                            className="h-8 w-24 rounded-md border border-input bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="number"
                            value={draft.stock}
                            onChange={(e) =>
                              updateDraftField(product, "stock", e.target.value)
                            }
                            className="h-8 w-20 rounded-md border border-input bg-background px-2 text-xs focus:border-primary focus:outline-none"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleToggleActive(product)}
                            className="cursor-pointer"
                          >
                            <Badge
                              variant={
                                product.isActive ? "delivered" : "secondary"
                              }
                            >
                              {product.isActive ? "Active" : "Hidden"}
                            </Badge>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-8 w-8"
                            disabled={isSaving}
                            onClick={() => handleSaveRow(product)}
                            title="Save price & stock"
                          >
                            {isSaving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
          )}
        </CardContent>
      </Card>

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Add New Product</CardTitle>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowAddModal(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateProduct} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Product Name</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. AquaPure RO+UV 12L"
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">Category</label>
                    <select
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as ProductCategory)
                      }
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">Stock</label>
                    <input
                      type="number"
                      required
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">
                      Retail Price (₹)
                    </label>
                    <input
                      type="number"
                      required
                      value={newRetailPrice}
                      onChange={(e) => setNewRetailPrice(e.target.value)}
                      placeholder="12999"
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">
                      Wholesale Price (₹)
                    </label>
                    <input
                      type="number"
                      required
                      value={newWholesalePrice}
                      onChange={(e) => setNewWholesalePrice(e.target.value)}
                      placeholder="9999"
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Description</label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Key specs and filtration stages..."
                    className="w-full rounded-lg border border-input bg-background p-2.5 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold block">
                    Product Image (Cloudinary Unsigned Upload)
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs font-medium hover:bg-muted">
                      {uploadingImage ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4 text-primary" />
                      )}
                      {uploadingImage ? "Uploading..." : "Choose Image"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleCloudinaryUpload}
                        disabled={uploadingImage}
                      />
                    </label>
                    {newImageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={newImageUrl}
                        alt="Uploaded preview"
                        className="h-10 w-10 rounded-lg object-cover border border-border"
                      />
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={creatingProduct || uploadingImage}
                  >
                    {creatingProduct && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Create Product
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

"use client";

import { useState, useRef } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saleSchema, SaleInput } from "@/lib/validators/sale";
import { createSale } from "@/actions/sales";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";
import { InvoiceModal } from "@/components/sales/invoice-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  ShoppingCart,
  Plus,
  Trash2,
  Loader2,
  Calculator,
  User,
  Phone,
  MapPin,
  Sparkles,
  ClipboardCheck,
  Calendar,
} from "lucide-react";
import { useRouter } from "next/navigation";

interface BillingFormProps {
  products: Array<{
    _id: string;
    name: string;
    category: string;
    metal: string;
    purity: string;
    weightPerPiece: number;
    quantity: number;
    sellingPrice: number;
  }>;
  rates: {
    goldRate22k: number;
    goldRate18k: number;
    silverRate: number;
    shopName: string;
  };
}

const getTodayIndianDate = () => {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
};

const getYesterdayIndianDate = () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const d = String(yesterday.getDate()).padStart(2, "0");
  const m = String(yesterday.getMonth() + 1).padStart(2, "0");
  const y = yesterday.getFullYear();
  return `${d}/${m}/${y}`;
};

export function BillingForm({ products, rates }: BillingFormProps) {
  const router = useRouter();
  const datePickerRef = useRef<HTMLInputElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<any | null>(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const safeRates = {
    goldRate22k: rates?.goldRate22k || 7200,
    goldRate18k: rates?.goldRate18k || 5900,
    silverRate: rates?.silverRate || 85,
    shopName: rates?.shopName || "Zeal Jewellers®",
  };
  const safeProducts = products || [];

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SaleInput>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      customerName: "",
      customerPhone: "",
      customerAddress: "",
      invoiceDate: getTodayIndianDate(),
      showGst: true,
      discount: 0,
      items: [
        {
          productId: "",
          name: "",
          qty: 1,
          productWeight: 0,
          productWeightUnit: "g",
          jadatarWeight: 0,
          jadatarWeightUnit: "g",
          nangWeight: 0,
          nangWeightUnit: "g",
          meenoWeight: 0,
          meenoWeightUnit: "g",
          netWeight: 0,
          weight: 0,
          pricePerGram: safeRates.goldRate22k,
          makingCharge: 150,
          hallmarkCharge: 0,
          jadatarCharge: 0,
          rhodiumCharge: 0,
          nangCharge: 0,
          meenoCharge: 0,
          lineTotal: 0,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const watchItems = watch("items") || [];
  const watchDiscount = watch("discount") || 0;

  // Quick rate preset filler function
  const applyRatePreset = (index: number, rate: number) => {
    setValue(`items.${index}.pricePerGram`, rate);
    updateLineTotal(index);
  };

  // Auto-fill price per gram based on selected product and current stored rates
  const handleProductSelect = (index: number, selectedId: string) => {
    const selectedProduct = safeProducts.find((p) => p._id === selectedId);
    if (!selectedProduct) return;

    const metalLower = (selectedProduct.metal || "").toLowerCase();
    const purityLower = (selectedProduct.purity || "").toLowerCase();

    let ratePerGram = safeRates.goldRate22k;

    if (metalLower.includes("silver") || selectedProduct.category === "Payal") {
      ratePerGram = safeRates.silverRate;
    } else if (metalLower.includes("gold")) {
      if (purityLower.includes("18")) {
        ratePerGram = safeRates.goldRate18k;
      } else {
        ratePerGram = safeRates.goldRate22k;
      }
    } else if (selectedProduct.sellingPrice > 0 && selectedProduct.weightPerPiece > 0) {
      ratePerGram = selectedProduct.sellingPrice / selectedProduct.weightPerPiece;
    }

    const qty = 1;
    const pWeight = selectedProduct.weightPerPiece || 0;
    const jWeight = 0;
    const nWeight = 0;
    const mWeight = 0;
    const netWeight = pWeight;
    const making = 120; // default ₹120 per gram making charge
    const hallmark = watchItems?.[index]?.hallmarkCharge || 0;
    const jadatar = watchItems?.[index]?.jadatarCharge || 0;
    const rhodium = watchItems?.[index]?.rhodiumCharge || 0;
    const nang = watchItems?.[index]?.nangCharge || 0;
    const meeno = watchItems?.[index]?.meenoCharge || 0;
    const lineTotal = qty * (netWeight * (ratePerGram + making) + hallmark + jadatar + rhodium + nang + meeno);

    setValue(`items.${index}.productId`, selectedProduct._id);
    setValue(`items.${index}.name`, selectedProduct.name);
    setValue(`items.${index}.qty`, qty);
    setValue(`items.${index}.productWeight`, pWeight);
    setValue(`items.${index}.productWeightUnit`, "g");
    setValue(`items.${index}.jadatarWeight`, jWeight);
    setValue(`items.${index}.jadatarWeightUnit`, "g");
    setValue(`items.${index}.nangWeight`, nWeight);
    setValue(`items.${index}.nangWeightUnit`, "g");
    setValue(`items.${index}.meenoWeight`, mWeight);
    setValue(`items.${index}.meenoWeightUnit`, "g");
    setValue(`items.${index}.netWeight`, netWeight);
    setValue(`items.${index}.weight`, netWeight);
    setValue(`items.${index}.pricePerGram`, ratePerGram);
    setValue(`items.${index}.makingCharge`, making);
    setValue(`items.${index}.lineTotal`, lineTotal);
  };

  const updateLineTotal = (index: number) => {
    const item = watchItems?.[index];
    if (!item) return;
    const q = Math.max(1, Number(item.qty) || 1);
    
    const rawPWeight = Math.max(0, Number(item.productWeight ?? item.weight) || 0);
    const pUnit = item.productWeightUnit || "g";
    const pWeightGrams = pUnit === "mg" ? rawPWeight / 1000 : rawPWeight;

    const rawJWeight = Math.max(0, Number(item.jadatarWeight) || 0);
    const jUnit = item.jadatarWeightUnit || "g";
    const jWeightGrams = jUnit === "mg" ? rawJWeight / 1000 : rawJWeight;

    const rawNWeight = Math.max(0, Number(item.nangWeight) || 0);
    const nUnit = item.nangWeightUnit || "g";
    const nWeightGrams = nUnit === "mg" ? rawNWeight / 1000 : rawNWeight;

    const rawMWeight = Math.max(0, Number(item.meenoWeight) || 0);
    const mUnit = item.meenoWeightUnit || "g";
    const mWeightGrams = mUnit === "mg" ? rawMWeight / 1000 : rawMWeight;

    const calculatedNetWeight = Math.max(0, Number((pWeightGrams - jWeightGrams - nWeightGrams - mWeightGrams).toFixed(4)));

    setValue(`items.${index}.netWeight`, calculatedNetWeight);
    setValue(`items.${index}.weight`, calculatedNetWeight);

    const p = Math.max(0, Number(item.pricePerGram) || 0);
    const m = Math.max(0, Number(item.makingCharge) || 0);
    const h = Math.max(0, Number(item.hallmarkCharge) || 0);
    const j = Math.max(0, Number(item.jadatarCharge) || 0);
    const r = Math.max(0, Number(item.rhodiumCharge) || 0);
    const n = Math.max(0, Number(item.nangCharge) || 0);
    const me = Math.max(0, Number(item.meenoCharge) || 0);

    const total = q * (calculatedNetWeight * (p + m) + h + j + r + n + me);
    setValue(`items.${index}.lineTotal`, Math.max(0, Number(total.toFixed(2))));
  };

  // Compute live subtotal & breakdown (metal price vs charges)
  let totalMetalPrice = 0;
  let totalMakingCharges = 0;
  let totalHallmarkCharges = 0;
  let totalJadatarCharges = 0;
  let totalRhodiumCharges = 0;
  let totalNangCharges = 0;
  let totalMeenoCharges = 0;
  let subtotal = 0;

  (watchItems || []).forEach((item) => {
    if (item) {
      const q = Math.max(1, Number(item.qty) || 1);
      const netWt = Number(item.netWeight ?? item.weight ?? 0);
      const rate = Number(item.pricePerGram || 0);
      const making = Number(item.makingCharge || 0);

      const metalCost = q * netWt * rate;
      const makingCost = q * netWt * making;

      totalMetalPrice += metalCost;
      totalMakingCharges += makingCost;
      totalHallmarkCharges += Number(item.hallmarkCharge) || 0;
      totalJadatarCharges += Number(item.jadatarCharge) || 0;
      totalRhodiumCharges += Number(item.rhodiumCharge) || 0;
      totalNangCharges += Number(item.nangCharge) || 0;
      totalMeenoCharges += Number(item.meenoCharge) || 0;
      subtotal += Number(item.lineTotal) || 0;
    }
  });

  const watchShowGst = watch("showGst") ?? true;
  const taxableBase = Math.max(0, subtotal - (Number(watchDiscount) || 0));
  const cgstAmount = watchShowGst ? Math.round(((taxableBase * 1.5) / 100) * 100) / 100 : 0;
  const sgstAmount = watchShowGst ? Math.round(((taxableBase * 1.5) / 100) * 100) / 100 : 0;
  const totalTaxAmount = cgstAmount + sgstAmount;
  const grandTotal = Math.max(0, taxableBase + totalTaxAmount);

  const onSubmit = async (values: SaleInput) => {
    setIsSubmitting(true);
    try {
      // Validate items against stock quantity & stock weight
      for (let i = 0; i < values.items.length; i++) {
        const item = values.items[i];
        const selectedProduct = safeProducts.find((p) => p._id === item.productId);
        if (selectedProduct) {
          const rawPWeight = Number(item.productWeight ?? item.weight ?? 0);
          const pUnit = item.productWeightUnit || "g";
          const pWeightGrams = pUnit === "mg" ? rawPWeight / 1000 : rawPWeight;
          const totalSoldWeight = Number(((item.qty || 1) * pWeightGrams).toFixed(4));

          if ((item.qty || 1) > selectedProduct.quantity) {
            toast.error(
              `Item #${i + 1} (${selectedProduct.name}): Requested quantity (${item.qty} pcs) exceeds available stock (${selectedProduct.quantity} pcs).`
            );
            setIsSubmitting(false);
            return;
          }

          if (totalSoldWeight > selectedProduct.weightPerPiece) {
            toast.error(
              `Item #${i + 1} (${selectedProduct.name}): Requested weight (${totalSoldWeight} g) exceeds available stock weight (${selectedProduct.weightPerPiece} g).`
            );
            setIsSubmitting(false);
            return;
          }
        }
      }

      const res = await createSale(values);
      if (res.success) {
        toast.success("Sale bill submitted successfully!");
        
        // Format object for instant invoice modal display
        let finalCreatedAt = new Date().toISOString();
        if (values.invoiceDate) {
          const raw = values.invoiceDate.trim();
          const dmyMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
          if (dmyMatch) {
            const d = parseInt(dmyMatch[1], 10);
            const m = parseInt(dmyMatch[2], 10);
            const y = parseInt(dmyMatch[3], 10);
            const now = new Date();
            finalCreatedAt = new Date(y, m - 1, d, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString();
          } else {
            const parsed = new Date(values.invoiceDate);
            if (!isNaN(parsed.getTime())) {
              finalCreatedAt = parsed.toISOString();
            }
          }
        }

        setCompletedSale({
          _id: typeof res.data === "string" ? res.data : (res.data?.saleId || ""),
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerAddress: values.customerAddress || "",
          paymentStatus: values.paymentStatus || "PAID",
          paymentMethod: values.paymentMethod || "Cash",
          showGst: values.showGst ?? true,
          items: values.items,
          discount: values.discount,
          totalAmount: grandTotal,
          createdAt: finalCreatedAt,
        });
        setInvoiceModalOpen(true);

        reset({
          customerName: "",
          customerPhone: "",
          customerAddress: "",
          invoiceDate: getTodayIndianDate(),
          showGst: true,
          discount: 0,
          items: [],
        });
        router.refresh();
      } else {
        toast.error(res.error || "Failed to process sale transaction");
      }
    } catch (err) {
      toast.error("An error occurred while creating sale bill.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left Column: Customer & Item Selection */}
          <div className="lg:col-span-2 space-y-6">
            {/* Customer Information Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <User className="h-4 w-4 text-amber-500" /> Customer Information
                </CardTitle>
                <CardDescription>Enter billing contact details</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Customer Full Name *
                  </label>
                  <div className="mt-1 relative">
                    <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="e.g. Rajesh Sharma"
                      className="pl-9"
                      {...register("customerName")}
                      disabled={isSubmitting}
                    />
                  </div>
                  {errors.customerName && (
                    <p className="mt-1 text-xs text-rose-500">
                      {errors.customerName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mobile Phone Number *
                  </label>
                  <div className="mt-1 relative">
                    <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="9876543210"
                      className="pl-9"
                      {...register("customerPhone")}
                      disabled={isSubmitting}
                    />
                  </div>
                  {errors.customerPhone && (
                    <p className="mt-1 text-xs text-rose-500">
                      {errors.customerPhone.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Bill / Invoice Date * (બિલ તારીખ)
                    </label>
                    <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-semibold">
                      DD/MM/YYYY
                    </span>
                  </div>
                  <div className="mt-1 relative flex items-center">
                    <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <Input
                      type="text"
                      inputMode="numeric"
                      placeholder="DD/MM/YYYY (e.g. 18/09/2026)"
                      maxLength={10}
                      className="pl-9 pr-10 font-mono text-sm tracking-wide font-medium"
                      {...register("invoiceDate")}
                      onChange={(e) => {
                        let val = e.target.value.replace(/[^\d/]/g, "");
                        const digits = val.replace(/\D/g, "");
                        if (digits.length <= 2) {
                          val = digits;
                        } else if (digits.length <= 4) {
                          val = `${digits.slice(0, 2)}/${digits.slice(2)}`;
                        } else {
                          val = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
                        }
                        setValue("invoiceDate", val, { shouldValidate: true });
                      }}
                      disabled={isSubmitting}
                    />
                    <input
                      type="date"
                      ref={datePickerRef}
                      className="sr-only"
                      tabIndex={-1}
                      onChange={(e) => {
                        if (e.target.value) {
                          const [y, m, d] = e.target.value.split("-");
                          setValue("invoiceDate", `${d}/${m}/${y}`, { shouldValidate: true });
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          datePickerRef.current?.showPicker?.();
                        } catch {
                          datePickerRef.current?.focus();
                        }
                      }}
                      title="Open Calendar (તારીખ પસંદ કરો)"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer transition-colors"
                    >
                      <Calendar className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => setValue("invoiceDate", getTodayIndianDate(), { shouldValidate: true })}
                      className="text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Today (આજે)
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">•</span>
                    <button
                      type="button"
                      onClick={() => setValue("invoiceDate", getYesterdayIndianDate(), { shouldValidate: true })}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:underline cursor-pointer"
                    >
                      Yesterday (ગઈકાલે)
                    </button>
                  </div>
                  {errors.invoiceDate && (
                    <p className="mt-1 text-xs text-rose-500">
                      {errors.invoiceDate.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Customer Address / City (સરનામું)
                  </label>
                  <div className="mt-1 relative">
                    <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      placeholder="e.g. 102, Station Road, Botad / Surat"
                      className="pl-9"
                      {...register("customerAddress")}
                      disabled={isSubmitting}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <label htmlFor="showGst" className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="showGst"
                      {...register("showGst")}
                      disabled={isSubmitting}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-amber-600 focus:ring-amber-500 accent-amber-600"
                    />
                    <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                      Include GST Number on Invoice Bill (GSTIN: 24BPLPR1615B1Z8)
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Payment Status *
                    </label>
                    <Select
                      {...register("paymentStatus")}
                      disabled={isSubmitting}
                      className="mt-1"
                    >
                      <option value="PAID">PAID</option>
                      <option value="PENDING">PENDING</option>
                      <option value="PARTIAL">PARTIAL</option>
                    </Select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Payment Method *
                    </label>
                    <Select
                      {...register("paymentMethod")}
                      disabled={isSubmitting}
                      className="mt-1"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI / GPay">UPI / GPay</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Bill Items Selection List */}
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2 text-amber-800 dark:text-amber-400">
                    <ShoppingCart className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Sale Bill Items
                  </CardTitle>
                  <CardDescription className="text-slate-500 dark:text-slate-400">Select products from stock & customize pricing</CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    append({
                      productId: "",
                      name: "",
                      qty: 1,
                      productWeight: 0,
                      productWeightUnit: "g",
                      jadatarWeight: 0,
                      jadatarWeightUnit: "g",
                      nangWeight: 0,
                      nangWeightUnit: "g",
                      meenoWeight: 0,
                      meenoWeightUnit: "g",
                      netWeight: 0,
                      weight: 0,
                      pricePerGram: safeRates.goldRate22k,
                      makingCharge: 100,
                      hallmarkCharge: 0,
                      jadatarCharge: 0,
                      rhodiumCharge: 0,
                      nangCharge: 0,
                      meenoCharge: 0,
                      lineTotal: 0,
                    })
                  }
                  className="text-xs"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add Another Item
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {fields.length === 0 ? (
                  <p className="text-center py-6 text-sm text-slate-500 dark:text-slate-400">
                    No items added yet. Click &quot;Add Another Item&quot; to pick products.
                  </p>
                ) : (
                  fields.map((field, index) => (
                    <div
                      key={field.id}
                      className="rounded-xl border border-amber-200 dark:border-slate-800 bg-amber-50/30 dark:bg-slate-900/60 p-4 space-y-4 relative shadow-2xs transition-colors duration-200"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-800 dark:text-amber-400">
                          Item #{index + 1}
                        </span>
                        {fields.length > 1 && (
                          <button
                            type="button"
                            onClick={() => remove(index)}
                            className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Select Product */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Select Inventory Product *
                          </label>
                          <Select
                            onChange={(e) => handleProductSelect(index, e.target.value)}
                            disabled={isSubmitting}
                            className="mt-1"
                          >
                            <option value="">-- Choose Stock Item --</option>
                            {safeProducts.map((p) => (
                              <option key={p._id} value={p._id} disabled={p.quantity <= 0 || p.weightPerPiece <= 0}>
                                {p.name} ({p.metal} {p.purity} • {p.quantity} pcs • {p.weightPerPiece}g in stock)
                              </option>
                            ))}
                          </Select>
                        </div>

                        {/* Custom Item Name */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Line Item Name *
                          </label>
                          <Input
                            placeholder="Product name"
                            className="mt-1"
                            {...register(`items.${index}.name`)}
                            disabled={isSubmitting}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {/* Qty */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                            Qty *
                          </label>
                          <Input
                            type="number"
                            min="1"
                            step="1"
                            className="mt-1"
                            {...register(`items.${index}.qty`, {
                              valueAsNumber: true,
                              onChange: () => updateLineTotal(index),
                            })}
                            disabled={isSubmitting}
                          />
                        </div>

                        {/* Product Weight */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Product Wt *
                            </label>
                            <div className="inline-flex rounded-md p-0.5 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                              <button
                                type="button"
                                onClick={() => {
                                  setValue(`items.${index}.productWeightUnit`, "g");
                                  updateLineTotal(index);
                                }}
                                className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                  (watchItems?.[index]?.productWeightUnit || "g") === "g"
                                    ? "bg-amber-600 text-white shadow-2xs"
                                    : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                }`}
                              >
                                g
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setValue(`items.${index}.productWeightUnit`, "mg");
                                  updateLineTotal(index);
                                }}
                                className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                  (watchItems?.[index]?.productWeightUnit || "g") === "mg"
                                    ? "bg-amber-600 text-white shadow-2xs"
                                    : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                }`}
                              >
                                mg
                              </button>
                            </div>
                          </div>
                          <Input
                            type="number"
                            min="0"
                            step="0.001"
                            placeholder="0"
                            {...register(`items.${index}.productWeight`, {
                              valueAsNumber: true,
                              onChange: () => updateLineTotal(index),
                            })}
                            disabled={isSubmitting}
                          />
                          {watchItems?.[index]?.productWeightUnit === "mg" && Number(watchItems?.[index]?.productWeight || 0) > 0 && (
                            <p className="text-[9px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono">
                              = {(Number(watchItems?.[index]?.productWeight || 0) / 1000).toFixed(3)} g
                            </p>
                          )}
                          {(() => {
                            const curItem = watchItems?.[index];
                            if (!curItem?.productId) return null;
                            const selP = safeProducts.find((p) => p._id === curItem.productId);
                            if (!selP) return null;

                            const q = Math.max(1, Number(curItem.qty) || 1);
                            const rawW = Number(curItem.productWeight ?? curItem.weight ?? 0);
                            const unit = curItem.productWeightUnit || "g";
                            const wGrams = unit === "mg" ? rawW / 1000 : rawW;
                            const totalSoldW = Number((q * wGrams).toFixed(4));

                            if (totalSoldW > selP.weightPerPiece) {
                              return (
                                <p className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 mt-1">
                                  ⚠️ Exceeds stock weight! (Max: {selP.weightPerPiece} g)
                                </p>
                              );
                            }
                            return (
                              <p className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Available: {selP.weightPerPiece} g
                              </p>
                            );
                          })()}
                        </div>

                        {/* Rate per gram */}
                        <div>
                          <div className="flex items-center justify-between mb-1 flex-wrap gap-1">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Rate / Gram (₹) *
                            </label>
                            <div className="flex gap-1 text-[9px] flex-wrap">
                              <button
                                type="button"
                                title={`Auto-fill 22K Gold Rate (${formatCurrency(safeRates.goldRate22k)}/g)`}
                                onClick={() => applyRatePreset(index, safeRates.goldRate22k)}
                                className="px-1 py-0.5 rounded bg-amber-100 dark:bg-slate-800 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-slate-700 hover:bg-amber-200 dark:hover:bg-slate-700 transition-colors font-medium"
                              >
                                22K
                              </button>
                              <button
                                type="button"
                                title={`Auto-fill 18K Gold Rate (${formatCurrency(safeRates.goldRate18k)}/g)`}
                                onClick={() => applyRatePreset(index, safeRates.goldRate18k)}
                                className="px-1 py-0.5 rounded bg-amber-100 dark:bg-slate-800 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-slate-700 hover:bg-amber-200 dark:hover:bg-slate-700 transition-colors font-medium"
                              >
                                18K
                              </button>
                              <button
                                type="button"
                                title={`Auto-fill Silver Rate (${formatCurrency(safeRates.silverRate)}/g)`}
                                onClick={() => applyRatePreset(index, safeRates.silverRate)}
                                className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors font-medium"
                              >
                                Silver
                              </button>
                            </div>
                          </div>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            {...register(`items.${index}.pricePerGram`, {
                              valueAsNumber: true,
                              onChange: () => updateLineTotal(index),
                            })}
                            disabled={isSubmitting}
                          />
                        </div>

                        {/* Making Charge per gram */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Making / g (₹) *
                            </label>
                            <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono font-bold">
                              Total: {formatCurrency((watchItems?.[index]?.qty || 1) * (watchItems?.[index]?.netWeight || watchItems?.[index]?.weight || 0) * (watchItems?.[index]?.makingCharge || 0))}
                            </span>
                          </div>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="e.g. 100"
                            {...register(`items.${index}.makingCharge`, {
                              valueAsNumber: true,
                              onChange: () => updateLineTotal(index),
                            })}
                            disabled={isSubmitting}
                          />
                        </div>
                      </div>

                      {/* Weight Deductions Row (Jadatar Weight, Stone Weight, Meeno Weight) */}
                      <div className="border-t border-amber-200/60 dark:border-slate-800 pt-3">
                        <div className="flex items-center justify-between mb-2 flex-wrap gap-1">
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider">
                            Weight Deductions (Jadatar, Stone, Meeno)
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 px-2.5 py-0.5 rounded-full font-mono">
                            Net Metal Wt: {Number(watchItems?.[index]?.netWeight ?? watchItems?.[index]?.weight ?? 0).toFixed(3)} g ({Math.round(Number(watchItems?.[index]?.netWeight ?? watchItems?.[index]?.weight ?? 0) * 1000)} mg)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {/* Jadatar Weight */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                Jadatar Wt
                              </label>
                              <div className="inline-flex rounded-md p-0.5 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.jadatarWeightUnit`, "g");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.jadatarWeightUnit || "g") === "g"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  g
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.jadatarWeightUnit`, "mg");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.jadatarWeightUnit || "g") === "mg"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  mg
                                </button>
                              </div>
                            </div>
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              placeholder={watchItems?.[index]?.jadatarWeightUnit === "mg" ? "e.g. 250 mg" : "0"}
                              {...register(`items.${index}.jadatarWeight`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                            {watchItems?.[index]?.jadatarWeightUnit === "mg" && Number(watchItems?.[index]?.jadatarWeight || 0) > 0 && (
                              <p className="text-[9px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono">
                                = {(Number(watchItems?.[index]?.jadatarWeight || 0) / 1000).toFixed(3)} g
                              </p>
                            )}
                          </div>

                          {/* Stone / Nang Weight */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                Nang / Stone Wt
                              </label>
                              <div className="inline-flex rounded-md p-0.5 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.nangWeightUnit`, "g");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.nangWeightUnit || "g") === "g"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  g
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.nangWeightUnit`, "mg");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.nangWeightUnit || "g") === "mg"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  mg
                                </button>
                              </div>
                            </div>
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              placeholder={watchItems?.[index]?.nangWeightUnit === "mg" ? "e.g. 500 mg" : "0"}
                              {...register(`items.${index}.nangWeight`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                            {watchItems?.[index]?.nangWeightUnit === "mg" && Number(watchItems?.[index]?.nangWeight || 0) > 0 && (
                              <p className="text-[9px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono">
                                = {(Number(watchItems?.[index]?.nangWeight || 0) / 1000).toFixed(3)} g
                              </p>
                            )}
                          </div>

                          {/* Meeno Weight */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                Meeno Wt
                              </label>
                              <div className="inline-flex rounded-md p-0.5 bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.meenoWeightUnit`, "g");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.meenoWeightUnit || "g") === "g"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  g
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setValue(`items.${index}.meenoWeightUnit`, "mg");
                                    updateLineTotal(index);
                                  }}
                                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded transition-colors ${
                                    (watchItems?.[index]?.meenoWeightUnit || "g") === "mg"
                                      ? "bg-amber-600 text-white shadow-2xs"
                                      : "text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
                                  }`}
                                >
                                  mg
                                </button>
                              </div>
                            </div>
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              placeholder={watchItems?.[index]?.meenoWeightUnit === "mg" ? "e.g. 100 mg" : "0"}
                              {...register(`items.${index}.meenoWeight`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                            {watchItems?.[index]?.meenoWeightUnit === "mg" && Number(watchItems?.[index]?.meenoWeight || 0) > 0 && (
                              <p className="text-[9px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono">
                                = {(Number(watchItems?.[index]?.meenoWeight || 0) / 1000).toFixed(3)} g
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Extra Customization Charges Row */}
                      <div className="border-t border-amber-200/60 dark:border-slate-800 pt-3">
                        <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wider block mb-2">
                          Extra Charges (Hallmark, Jadatar, Rodium, Nang, Meeno)
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                          {/* Hallmark */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Hall Mark (₹)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              className="mt-1"
                              {...register(`items.${index}.hallmarkCharge`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                          </div>

                          {/* Jadatar */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Jadatar (₹)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              className="mt-1"
                              {...register(`items.${index}.jadatarCharge`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                          </div>

                          {/* Rodium */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Rodium (₹)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              className="mt-1"
                              {...register(`items.${index}.rhodiumCharge`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                          </div>

                          {/* Nang */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Nang / Stone (₹)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              className="mt-1"
                              {...register(`items.${index}.nangCharge`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                          </div>

                          {/* Meeno */}
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Meeno (₹)
                            </label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              className="mt-1"
                              {...register(`items.${index}.meenoCharge`, {
                                valueAsNumber: true,
                                onChange: () => updateLineTotal(index),
                              })}
                              disabled={isSubmitting}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end pt-1">
                        <div className="text-right">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Line Total:</span>
                          <strong className="text-sm font-bold text-amber-800 dark:text-amber-400 font-serif">
                            {formatCurrency(watchItems?.[index]?.lineTotal || 0)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  ))
                )}
                {errors.items && (
                  <p className="text-xs text-rose-500">{errors.items.message}</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Checkout Summary Box */}
          <div className="space-y-6">
            <Card className="border-amber-300 dark:border-slate-800 bg-white dark:bg-slate-900 lg:sticky lg:top-24 shadow-md">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-800 dark:text-amber-400">
                  <Calculator className="h-5 w-5 text-amber-600 dark:text-amber-400" /> Bill Summary
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">Total settlement calculation</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2.5 border-b border-amber-100 dark:border-slate-800 pb-4 text-xs">
                  {/* 1. Pure Gold / Metal Base Price */}
                  <div className="flex justify-between text-slate-700 dark:text-slate-300 font-medium">
                    <span>Gold / Metal Base Price:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(totalMetalPrice)}</span>
                  </div>

                  {/* 2. Making Charges */}
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>(+) Making Charges:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{formatCurrency(totalMakingCharges)}</span>
                  </div>

                  {/* Itemized Extra Charges */}
                  {totalHallmarkCharges > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>(+) Hallmark Charge (HM):</span>
                      <span className="font-mono font-medium">{formatCurrency(totalHallmarkCharges)}</span>
                    </div>
                  )}

                  {totalJadatarCharges > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>(+) Jadatar Charge:</span>
                      <span className="font-mono font-medium">{formatCurrency(totalJadatarCharges)}</span>
                    </div>
                  )}

                  {totalRhodiumCharges > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>(+) Rhodium Charge:</span>
                      <span className="font-mono font-medium">{formatCurrency(totalRhodiumCharges)}</span>
                    </div>
                  )}

                  {totalNangCharges > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>(+) Stone / Nang Charge:</span>
                      <span className="font-mono font-medium">{formatCurrency(totalNangCharges)}</span>
                    </div>
                  )}

                  {totalMeenoCharges > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400">
                      <span>(+) Meeno Charge:</span>
                      <span className="font-mono font-medium">{formatCurrency(totalMeenoCharges)}</span>
                    </div>
                  )}

                  {/* 4. Subtotal */}
                  <div className="flex justify-between text-slate-800 dark:text-slate-200 font-semibold border-t border-slate-200 dark:border-slate-800 pt-2 text-sm">
                    <span>Items Subtotal:</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100">{formatCurrency(subtotal)}</span>
                  </div>

                  {/* 5. Flat Discount */}
                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Flat Discount Amount (₹)
                    </label>
                    <Input
                      type="number"
                      placeholder="0"
                      {...register("discount")}
                      disabled={isSubmitting}
                    />
                  </div>

                  {/* 6. GST Taxes (CGST + SGST @ 1.5% each) */}
                  {watchShowGst && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>(+) CGST @ 1.5%:</span>
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                          {formatCurrency(cgstAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>(+) SGST @ 1.5%:</span>
                        <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                          {formatCurrency(sgstAmount)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs py-2 px-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800/50 text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5 font-medium text-amber-900 dark:text-amber-400">
                    <Calendar className="h-3.5 w-3.5" /> Bill Date (તારીખ):
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                    {watch("invoiceDate") || "Not set"}
                  </span>
                </div>

                <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 p-4 border border-amber-300 dark:border-amber-500/30">
                  <span className="text-xs text-amber-800 dark:text-amber-400 font-semibold block">
                    GRAND TOTAL PAYABLE
                  </span>
                  <div className="text-3xl font-bold font-serif text-amber-900 dark:text-amber-300 mt-1">
                    {formatCurrency(grandTotal)}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting || fields.length === 0}
                  className="w-full h-12 text-base font-bold shadow-lg"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Processing Sale...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="mr-2 h-5 w-5" /> Generate Official Bill
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {/* Invoice Receipt Modal */}
      <InvoiceModal
        isOpen={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        sale={completedSale}
        shopName={safeRates.shopName}
      />
    </div>
  );
}

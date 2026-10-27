import React, { createContext, useContext, useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ShoppingBag, Trash2, Send, Package, MapPin, IndianRupee, CheckCircle2, Loader2, Plus, Minus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export interface RfqItem {
  id: string;
  name: string;
  category: string;
  supplierId: string;
  supplierName: string;
  unitPrice: number;
  unit: string;
  specSize?: string;
  specGrade?: string;
  moq?: number;
  quantity: number;
  image?: string;
}

interface RfqContextType {
  cart: RfqItem[];
  addToRfq: (item: Omit<RfqItem, "quantity">) => void;
  removeFromRfq: (id: string) => void;
  updateQuantity: (id: string, delta: number) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
}

const STORAGE_KEY = "screww_rfq_cart";

const RfqContext = createContext<RfqContextType | undefined>(undefined);

export const RfqCartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cart, setCart] = useState<RfqItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const { user } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pincode, setPincode] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (e) {
      console.error("Failed to save RFQ cart:", e);
    }
  }, [cart]);

  const addToRfq = (item: Omit<RfqItem, "quantity">) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...item, quantity: item.moq || 1 }];
    });
    toast.success(`Added ${item.name} to RFQ Cart!`);
  };

  const removeFromRfq = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
    toast.info("Item removed from RFQ Cart");
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.id === id) {
            const min = i.moq || 1;
            const newQty = Math.max(min, i.quantity + delta);
            return { ...i, quantity: newQty };
          }
          return i;
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const totalEstCost = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  // Group items by supplier
  const itemsBySupplier = cart.reduce((acc, item) => {
    if (!acc[item.supplierId]) {
      acc[item.supplierId] = {
        supplierName: item.supplierName,
        items: [],
      };
    }
    acc[item.supplierId].items.push(item);
    return acc;
  }, {} as Record<string, { supplierName: string; items: RfqItem[] }>);

  const handleSubmitConsolidatedRfq = async () => {
    if (!user) {
      toast.error("Please sign in to send a quote request");
      return;
    }

    if (cart.length === 0) {
      toast.error("Your RFQ Cart is empty");
      return;
    }

    if (!pincode || pincode.length < 6) {
      toast.error("Please enter a valid 6-digit delivery PIN code");
      return;
    }

    setIsSubmitting(true);
    try {
      // Send individual inquiry per supplier
      for (const [supplierId, group] of Object.entries(itemsBySupplier)) {
        const itemLines = group.items
          .map(
            (item) =>
              `• ${item.name} (${item.quantity} ${item.unit}) @ ₹${item.unitPrice}/${item.unit}${
                item.specSize ? ` [Spec: ${item.specSize}]` : ""
              }`
          )
          .join("\n");

        const messageContent = `🛒 CONSOLIDATED MATERIAL RFQ:\n\nRequested Materials:\n${itemLines}\n\nDelivery PIN Code: ${pincode}\n${
          notes ? `Additional Notes: ${notes}` : ""
        }`;

        const { error } = await supabase.from("supplier_requests").insert({
          supplier_id: supplierId,
          customer_id: user.id,
          type: "bulk_quote",
          status: "pending",
          message: messageContent,
          customer_name: user.user_metadata?.full_name || (user.email && !user.email.toLowerCase().endsWith("@screww.in") ? user.email : "Client"),
          customer_email: user.email && !user.email.toLowerCase().endsWith("@screww.in") ? user.email : null,
          customer_phone: user.user_metadata?.phone || user.phone || null,
        });

        if (error) console.error(`Error sending RFQ to supplier ${supplierId}:`, error);
      }

      toast.success(`Consolidated RFQ sent to ${Object.keys(itemsBySupplier).length} supplier(s)!`);
      clearCart();
      setIsCartOpen(false);
    } catch (err: any) {
      console.error("Error submitting consolidated RFQ:", err);
      toast.error("Failed to submit consolidated RFQ");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RfqContext.Provider
      value={{
        cart,
        addToRfq,
        removeFromRfq,
        updateQuantity,
        clearCart,
        isCartOpen,
        setIsCartOpen,
      }}
    >
      {children}

      {/* Floating Trigger Button */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50">
          <Button
            onClick={() => setIsCartOpen(true)}
            size="lg"
            className="rounded-full h-14 px-6 bg-primary text-primary-foreground hover:bg-primary/90 shadow-2xl border-2 border-white flex items-center gap-3 group animate-bounce"
          >
            <div className="relative">
              <ShoppingBag className="h-6 w-6 group-hover:scale-110 transition-transform" />
              <span className="absolute -top-2 -right-2 bg-accent text-accent-foreground text-xs font-black h-5 w-5 rounded-full flex items-center justify-center border-2 border-primary">
                {cart.length}
              </span>
            </div>
            <span className="font-extrabold text-sm hidden sm:inline">RFQ Cart</span>
            <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-bold">
              ₹{totalEstCost.toLocaleString()}
            </span>
          </Button>
        </div>
      )}

      {/* Cart Drawer */}
      <Sheet open={isCartOpen} onOpenChange={setIsCartOpen}>
        <SheetContent className="w-full sm:max-w-lg p-0 flex flex-col h-full bg-card">
          <SheetHeader className="p-6 bg-primary text-primary-foreground border-b border-primary/10 shrink-0">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-xl font-display font-extrabold text-white flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-accent" /> Consolidated RFQ Cart
              </SheetTitle>
              <Badge className="bg-accent text-accent-foreground font-bold">
                {cart.length} Items
              </Badge>
            </div>
            <SheetDescription className="text-primary-foreground/80 text-xs">
              Request quotes for multiple materials across different suppliers in 1 click!
            </SheetDescription>
          </SheetHeader>

          {/* Cart List */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {cart.length === 0 ? (
              <div className="py-20 text-center space-y-3">
                <Package className="h-12 w-12 text-muted-foreground/30 mx-auto" />
                <p className="text-muted-foreground font-medium">Your RFQ Cart is empty</p>
                <p className="text-xs text-muted-foreground">
                  Browse material suppliers and click "Add to RFQ" to build your order list.
                </p>
              </div>
            ) : (
              Object.entries(itemsBySupplier).map(([supplierId, group]) => (
                <div key={supplierId} className="border border-border/80 rounded-2xl p-4 bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between border-b border-border/60 pb-2">
                    <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                      <Package className="h-4 w-4 text-primary" /> {group.supplierName}
                    </span>
                    <span className="text-xs text-muted-foreground font-medium">
                      {group.items.length} item(s)
                    </span>
                  </div>

                  <div className="space-y-3">
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border/60"
                      >
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-xs truncate text-foreground">{item.name}</h4>
                          <p className="text-[11px] text-muted-foreground">
                            ₹{item.unitPrice} per {item.unit}
                            {item.specSize && ` • ${item.specSize}`}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-muted rounded-lg p-1">
                            <button
                              onClick={() => updateQuantity(item.id, -1)}
                              className="h-6 w-6 rounded bg-card hover:bg-muted-foreground/10 flex items-center justify-center text-xs font-bold"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="text-xs font-extrabold px-1 min-w-[20px] text-center">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.id, 1)}
                              className="h-6 w-6 rounded bg-card hover:bg-muted-foreground/10 flex items-center justify-center text-xs font-bold"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeFromRfq(item.id)}
                            className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}

            {cart.length > 0 && (
              <div className="space-y-4 pt-2 border-t border-border">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary" /> Delivery PIN Code
                  </Label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder="e.g. 400001"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="h-11 rounded-xl font-semibold border-border/80"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Project Notes / Special Delivery Requirements
                  </Label>
                  <Textarea
                    placeholder="Site accessibility, preferred delivery date..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="rounded-xl border-border/80 min-h-[60px] text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit */}
          {cart.length > 0 && (
            <SheetFooter className="p-6 bg-muted/40 border-t border-border shrink-0 space-y-3 sm:space-y-0">
              <div className="w-full space-y-3">
                <div className="flex justify-between items-center text-sm font-bold">
                  <span className="text-muted-foreground">Est. Consolidated Total:</span>
                  <span className="text-lg font-black text-primary font-display">
                    ₹{totalEstCost.toLocaleString()}
                  </span>
                </div>
                <Button
                  onClick={handleSubmitConsolidatedRfq}
                  disabled={isSubmitting}
                  className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-extrabold text-base rounded-xl shadow-lg shadow-primary/20"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  ) : (
                    <Send className="h-4 w-4 mr-2" />
                  )}
                  Send 1-Click Consolidated RFQ
                </Button>
              </div>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
    </RfqContext.Provider>
  );
};

export const useRfqCart = () => {
  const context = useContext(RfqContext);
  if (!context) {
    throw new Error("useRfqCart must be used within an RfqCartProvider");
  }
  return context;
};

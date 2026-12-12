import { describe, it, expect } from "vitest";
import { parseProjectRequestDetails } from "@/features/contractor-dashboard/requestDetails";

describe("parseProjectRequestDetails", () => {
  it("returns null without a request", () => {
    expect(parseProjectRequestDetails(null)).toBeNull();
  });

  it("reads embedded brief metadata and strips internal markers", () => {
    const d = parseProjectRequestDetails({
      title: "Kitchen Brief",
      description:
        'Need modular kitchen [APPROVED_BY_HOMEOWNER]\n<!-- BRIEF_META: {"projectType":"Interior","budgetRange":"2-5 Lakh","startDate":"Next month","pincode":"500001"} -->',
      customer_name: "Ravi",
      customer_phone: "+91 98765 43210",
      customer_email: "9876543210@screww.in",
    });
    expect(d.projectType).toBe("Interior");
    expect(d.budget).toBe("2-5 Lakh");
    expect(d.timeline).toBe("Next month");
    expect(d.location).toBe("PIN: 500001");
    expect(d.customerName).toBe("Ravi");
    expect(d.clientPhone).toBe("9876543210");
    expect(d.clientEmail).toBe(""); // synthetic login emails are never shown as contact emails
  });

  it("falls back to text fields and defaults", () => {
    const d = parseProjectRequestDetails({ title: "Quote Request for painter", description: "Budget: 50000\nTimeline: ASAP" });
    expect(d.projectType).toBe("painter");
    expect(d.budget).toBe("50000");
    expect(d.timeline).toBe("ASAP");
    expect(d.customerName).toBe("Homeowner");
  });
});

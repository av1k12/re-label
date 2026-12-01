export function buyerStatusLabel(status: string) {
  switch (status) {
    case "pending":
      return "Confirming your payment…";
    case "paid":
      return "The seller has your address and will ship it.";
    case "shipped":
      return "Completed";
    case "refunded":
      return "Refunded";
    default:
      return status;
  }
}

export function sellerStatusLabel(status: string) {
  switch (status) {
    case "pending":
      return "Payment processing";
    case "paid":
      return "Ship now";
    case "shipped":
      return "Shipped";
    case "refunded":
      return "Refunded";
    default:
      return status;
  }
}

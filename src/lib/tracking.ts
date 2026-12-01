export function trackingUrl(number: string) {
  const compact = number.replace(/[\s-]/g, "");
  if (/^1Z[A-Z0-9]{16}$/i.test(compact)) {
    return `https://www.ups.com/track?tracknum=${encodeURIComponent(compact)}`;
  }
  if (
    /^(94|93|92|91|95)\d{18,24}$/.test(compact) ||
    /^[A-Z]{2}\d{9}US$/i.test(compact) ||
    /^420\d{27,34}$/.test(compact)
  ) {
    return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(compact)}`;
  }
  if (/^\d{12}$/.test(compact) || /^\d{15}$/.test(compact) || /^96\d{18,22}$/.test(compact)) {
    return `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(compact)}`;
  }
  return `https://t.17track.net/en#nums=${encodeURIComponent(compact)}`;
}

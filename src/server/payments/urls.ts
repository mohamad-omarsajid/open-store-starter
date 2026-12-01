/** Where gateways send the buyer back. The frontend renders these pages. */
export function orderReturnUrl(appUrl: string, orderNumber: string) {
  return `${appUrl}/checkout/complete?order=${encodeURIComponent(orderNumber)}`;
}

export function checkoutCancelUrl(appUrl: string, orderNumber: string) {
  return `${appUrl}/checkout?cancelled=${encodeURIComponent(orderNumber)}`;
}

export function providerReturnUrl(appUrl: string, provider: string, orderNumber: string) {
  return `${appUrl}/api/payments/${provider}/return?order=${encodeURIComponent(orderNumber)}`;
}

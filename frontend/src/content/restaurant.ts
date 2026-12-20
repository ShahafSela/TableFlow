// Implements: F-01 (static presentation copy)
/**
 * Presentation-only copy for the single restaurant this deployment serves.
 * `GET /restaurant` returns name, hours and slot length only; these fields are
 * placeholders until the team decides whether F-01 should expose them.
 */
export const restaurantCopy = {
  cuisine: 'מטבח ים־תיכוני עונתי',
  city: 'תל אביב',
  address: 'נחלת בנימין 41, תל אביב',
  description:
    'מטבח פתוח, תנור עצים ותפריט שמשתנה לפי מה שמגיע מהשוק. רשימת יין קצרה ובעיקר מקומית.',
  maxOnlineGuests: 8,
}

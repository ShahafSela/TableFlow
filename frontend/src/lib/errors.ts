import { ApiError } from '../services/errors'

/** The API explains rejected requests in English. */
function badRequestMessage(message: string): string {
  if (message.includes('in the past')) return 'המועד כבר עבר. בחרו שעה אחרת.'
  if (message.includes('opening hours')) return 'השעה מחוץ לשעות הפעילות. בחרו שעה אחרת.'
  if (message.includes('verified email')) return 'יש לאמת את כתובת האימייל של החשבון.'
  return 'הבקשה נדחתה. בדקו את הפרטים ונסו שוב.'
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      if (error.message.includes('already started')) return 'ההזמנה כבר התחילה ואי אפשר לשנות אותה.'
      if (error.message.includes('cannot be changed')) return 'אי אפשר לשנות את ההזמנה. היא בוטלה או נסגרה.'
      if (error.message.includes('changed meanwhile')) return 'ההזמנה השתנתה בינתיים. רעננו ונסו שוב.'
      return 'השעה הזו התמלאה זה עתה. בחרו שעה אחרת.'
    }
    if (error.status === 401) {
      return 'צריך להתחבר כדי להמשיך.'
    }
    if (error.status === 403) {
      return 'אין הרשאה לצפות במסך הזה.'
    }
    if (error.status === 404) {
      return 'הפריט המבוקש לא נמצא.'
    }
    if (error.status === 400 && !/[\u0590-\u05FF]/.test(error.message)) {
      return badRequestMessage(error.message)
    }
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'לא ניתן להשלים את הפעולה.'
}

import { ApiError } from '../services/errors'

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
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
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'לא ניתן להשלים את הפעולה.'
}

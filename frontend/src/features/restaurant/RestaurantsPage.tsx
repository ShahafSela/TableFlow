// Implements: F-01 (every restaurant as a card that opens its booking page)
import { Link } from 'react-router-dom'
import { useServices } from '../../app/useServices'
import { EmptyState, Loading, RetryBanner } from '../../components/Feedback'
import { restaurantCard } from '../../content/restaurant'
import { useResource } from '../../lib/useResource'
import pages from '../../styles/pages.module.css'
import { RestaurantArt } from './RestaurantArt'
import styles from './RestaurantsPage.module.css'

export function RestaurantsPage() {
  const { restaurant } = useServices()
  const list = useResource(() => restaurant.listRestaurants(), 'restaurants')

  return (
    <main className={styles.page}>
      <h1 className={pages.title}>איפה אוכלים?</h1>
      <p className={pages.lead}>בחרו מסעדה כדי לראות שעות פנויות ולהזמין שולחן.</p>
      {list.error ? <RetryBanner message={list.error} onRetry={list.reload} /> : null}
      {!list.data && !list.error ? <Loading /> : null}
      {list.data?.length === 0 ? <EmptyState title="אין מסעדות להצגה" /> : null}
      {list.data?.length ? (
        <ul className={styles.list}>
          {list.data.map((item) => {
            const { tagline } = restaurantCard(item.restaurantId)
            return (
              <li key={item.restaurantId}>
                <Link to={`/restaurants/${encodeURIComponent(item.restaurantId)}`} className={styles.card}>
                  <RestaurantArt restaurantId={item.restaurantId} className={styles.art} />
                  <div className={styles.body}>
                    <h2 className={styles.name}>{item.name}</h2>
                    {tagline ? <p className={pages.muted}>{tagline}</p> : null}
                    {item.openHour && item.closeHour ? (
                      <p className={pages.muted}>
                        פתוח כל יום{' '}
                        <bdi className={pages.num}>
                          {item.openHour}–{item.closeHour}
                        </bdi>
                      </p>
                    ) : null}
                    <span className={styles.action}>להזמנת שולחן</span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : null}
    </main>
  )
}

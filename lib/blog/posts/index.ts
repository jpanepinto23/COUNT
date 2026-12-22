import type { Post } from '../types'
import appsThatPay from './apps-that-pay-you-to-work-out'
import getPaid from './get-paid-to-work-out'
import sweatcoinAlternatives from './sweatcoin-alternatives'
import stravaRewards from './strava-rewards'
import garminRewards from './garmin-rewards'
import appleWatchRewards from './apple-watch-rewards'
import nobullDiscount from './nobull-discount'
import stayConsistent from './how-to-stay-consistent-working-out'
import payingToExercise from './does-paying-people-to-exercise-work'
import supplements from './save-money-on-supplements'

// Order here is the order on /blog when dates tie, and drives "Keep reading".
export const POSTS: Post[] = [
  appsThatPay,
  getPaid,
  sweatcoinAlternatives,
  stravaRewards,
  garminRewards,
  appleWatchRewards,
  nobullDiscount,
  stayConsistent,
  payingToExercise,
  supplements,
]

export function getPost(slug: string): Post | undefined {
  return POSTS.find(p => p.slug === slug)
}

export function formatDate(iso: string) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

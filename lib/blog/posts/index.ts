import type { Post } from '../types'
import appsThatPay from './apps-that-pay-you-to-work-out'
import stravaRewards from './strava-rewards'
import nobullDiscount from './nobull-discount'

// Order here is the order on /blog when dates tie, and drives "Keep reading".
export const POSTS: Post[] = [appsThatPay, stravaRewards, nobullDiscount]

export function getPost(slug: string): Post | undefined {
  return POSTS.find(p => p.slug === slug)
}

export function formatDate(iso: string) {
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

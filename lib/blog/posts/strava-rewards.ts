import type { Post } from '../types'

const post: Post = {
  slug: 'strava-rewards',
  title: 'Does Strava Give You Rewards? How to Earn From Your Strava Workouts',
  description: 'Strava itself pays nothing, but it can feed rewards from adidas adiClub and apps like COUNT. Here is how each works and what counts.',
  keyword: 'strava rewards',
  date: '2026-12-22',
  body: `
Strava doesn't pay you for activities. Other programs can read your Strava data and reward it, though, so a run you upload once can earn in more than one place. Below are the two that work at the end of 2026 and how to connect them.

## adidas adiClub

Strava and adidas link accounts so your activities earn adiClub points automatically. From [Strava's support page](https://support.strava.com/en-us/articles/15926451-strava-reward-integration-with-adidas):

- It's only in the US and Canada, and your adiClub account has to be based there.
- In the US, runs, walks and hikes earn 3 points per mile, and rides earn 2 points per mile.
- You can earn up to 80 points a day.
- Only GPS activities count. Manual entries don't.
- Points are redeemed in adiClub for adidas gear, experiences or a Strava subscription.

To connect, open the adidas club in the Strava app, tap Connect account on the rewards card, then sign in to adiClub or create an account and authorize it. Because it needs GPS, lifting, classes, treadmill runs and indoor rides don't earn anything.

## COUNT

I built COUNT, so weigh this part with that in mind.

After you connect Strava once, COUNT credits your workouts from it automatically. Your workout each day is verified and earns 500 coins, and a 7-day streak adds 50%. Coins go toward discounts at NOBULL, Momentous, Thorne and Trifecta.

COUNT pays per workout rather than per mile, and it doesn't need GPS. A strength session recorded on a watch with heart rate earns the same 500 coins as a run. Manual Strava entries don't verify.

If you track workouts on an Apple Watch, turn on Health sync in the Strava app. Watch workouts then go to Strava and on to COUNT.

## What this looks like in practice

I record everything on a Garmin Forerunner 965, and it syncs to Strava on its own. This winter most of my runs have been on a treadmill at 6am, plus two or three strength sessions a week. On adiClub, none of the treadmill runs or lifts would earn a point, because none of them have GPS. On COUNT, each of those mornings counts as a verified workout, since the watch recorded heart rate.

[[cta]]

## Using both

Strava lets you connect more than one app, so the same 5 mile run could earn 15 adiClub points and 500 COUNT coins. Record on your watch, let it sync to Strava, and each connected app picks it up.

## Strava challenges and subscription

Strava's monthly challenges mostly award digital badges. The paid subscription adds training and route features but no rewards. adiClub does list a Strava subscription as one of its rewards, so your runs can go toward paying for it.

## Questions people ask

### Does Strava pay you to run?

Not directly. Partner programs like adiClub pay you in points for runs you log on Strava.

### Do manual Strava activities earn rewards?

No. adiClub needs GPS, and COUNT only verifies Strava workouts recorded with a device, meaning they have heart rate or distance. You can still log a workout by hand in COUNT for 200 coins.

### Is it safe to connect Strava to reward apps?

You approve each connection on Strava's own screen, and you can disconnect any app in your Strava settings.
`,
}

export default post

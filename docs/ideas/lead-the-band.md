# Idea: Lead the band (removed 2026-12-10, kept here)

## What it was
In a gig shared with the band (signed in), the owner or an editor tapped **📡 Lead**.
Every other member saw a bar "X is leading · Follow". Followers' phones then opened
the song the leader opened, as it happened. Stop ended it; a lead nobody stopped
was ignored after 4 hours.

## Why it was removed
Nobody in our band used it and few bands would: each player opens the next song
themselves, and the swipe/dock does that in one tap. It added a button to every
song and a live connection per shared gig for little gain.

## How to bring it back
The full working code and its tests are in git, in the commit before the removal:

    git show 3e1c70a:src/template.html   # search for "live: the leader's song"
    git show 3e1c70a:tests/cloud.test.html   # section "live: the leader's song opens"

Pieces: `live` state, `liveSync` (one Firestore listener per shared gig on
`gigs/{doc}/live/now`), `onLive`, `liveJump`, `liveSend`, `liveToggle`, `liveBar`,
the `📡 Lead` buttons in the song toolbar and the gig page, the help entry and the
translations. The Firestore rules for `live/now` are still in `firestore.rules`
(only members can read; only editors can write, in their own name), and
deleting a gig still deletes its `live/now` doc.

## If it comes back, ideas to make it worth it
- Only show Lead when a gig has 2+ members actually signed in.
- Let the singer follow on a tablet in Together view (chords over the words).
- Send the scroll position too, not only the song.

# Round 3b: boss chases (and what comes next)

## Boss chases

A world of levels ends with a boss who has run off with the ball. Bosses live in
`src/bosses.ts` (one entry each); the chase itself is the "Boss chases" section of
`src/scenes/GameScene.ts`, run as a mode of the normal trail on the boss's level art.

How a chase plays:

1. The boss rides ahead (right side of the screen) and throws things back at the pet.
   - `roll`: lands on the trail and rolls at the pet faster than the trail. Jump it.
   - `drop`: lands on the trail and stays put. Jump it.
   - `fly`: comes at head height. Slide under it (or jump right over).
   Throws are spaced by when they reach the pet (`phases[].gapMs`), so two never arrive too close together.
2. After the round's throws the boss hits a pothole, gets dizzy and drifts back next to the pet.
   A jump into it is a tag (+100 points, 5 treats). Miss it and it shakes it off, throws two more, and gets dizzy again.
3. Rounds get faster with each tag. Three tags and the boss drops the ball; catching it wins.
4. Bumps use the usual 3 paws. No distractions, power bonuses, letters or sniff spots in a chase, and the speed stays the same.

Progress: `progress.bosses` lists the bosses beaten. Winning the level before a boss opens the
next level only once the boss is beaten. Players who were already past it keep their levels;
for them the boss is optional (the end card offers it with a "Skip to Level N" button).
The first win puts the boss's treat chest in the jar (Bandit: 250). A chase never touches the
level's own best score or stars.

On the map the boss stop sits on the trail after its level (red ring, a tick once beaten).
The home screen's Play starts the boss while it stands in the way.

### Bandit the Raccoon (after Level 5, Main Street)

Rides a red shopping cart, throws trash can lids (rolling and flying) and banana peels.
Art in `public/art/boss/` (painted with OpenAI gpt-image-2 from a sheet of our painted art, 29 Nov):
`bandit-ride`, `bandit-throw`, `bandit-dizzy` (same size, so they swap in place), `bandit-run`
(end card), `boss-lid`, `boss-lid-fly`, `boss-peel`. If a file doesn't load, a plain stand-in is drawn.

### Still to come

- Big Honk the Goose (after 10), Billy the Mountain Goat (after 15), Vroom-9000 (after 21): a new entry in `BOSSES` each, plus art.
- Rocket Pack with Mars Dash and Ring Planet.
- Daily Trail.

<a href="https://layerwise.app"><img src="https://layerwise.app/powered-by.png" alt="Powered by Layerwise" width="174" height="28" /></a>

# Underfoot

A website for a small animal shelter. Visitors meet 1 real animal at its real size, see where its day and theirs don't fit, and ask to adopt, foster, or volunteer without an account. Staff keeps the animals, applications, visits, and shifts in 1 calm place that works on a phone.

The sample is a made-up shelter in an old feed store in Tulsa: 34 animals, 12 who went home, 5 people, and a goat.

- `/` is the public site.
- `/demo` is the staff side with the sample shelter. It lives in your browser, and nothing is sent.
- `/dashboard` is the real staff side. `/sign-in` opens it.

## Start

Layerwise runs the preview for you. Anywhere else, with Node 24 and pnpm:

```bash
pnpm install
pnpm db:migrate      # the local database
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm test` | The rules: sizes, questions, races, roles, privacy, limits |
| `pnpm lint` | oxlint, warnings count |
| `pnpm check-types` | TypeScript |
| `pnpm build` | Build for Cloudflare Workers |
| `pnpm photo` | Get the photos of 1 sample animal ready |
| `pnpm db:generate --name <change>` | A migration after a change in `src/db/schema.ts` |

## Make it yours

1. Open `src/shelter.config.ts`. Name, address, hours, colors, fonts, limits, fees, the weekly shifts, the staff on the contact page, and which parts are on are all there, and TypeScript tells you when something is missing.
2. Set `ownerEmail` to your own address.
3. Set `donationUrl` to your donation page. Only an `https` address is linked. Underfoot never takes payments itself.
4. Open `/sign-up`, type that address, and enter the code from the email. That works 1 time. You are the owner, and everybody else joins by invitation from **More → People**.
5. When you have your own animals, set `parts.sampleShelter` to `false`. The sample leaves the database, and animals you added or changed stay.

A new font is installed with pnpm, imported at the top of `src/styles/design-system.css`, and named under `fonts` in the config file.

## Change a sample animal

Each animal is 1 plain text file in `sample/animals/`. Animals who went home are in `sample/home/`. The file name is the address: `otis.md` is `/animals/otis`.

```text
---
name: Otis
species: dog                 dog, cat, rabbit, or goat
breed: Hound mix
sex: male
age: 2 years                 days, weeks, months, or years
weight: 24 lb
shoulder: 14 in
stands: 48 cm                floor to the top of the ears, as in the photo
faces: left                  the way it looks and walks off: left or right
status: hold                 available, hold, foster, or notready
arrived: 10 days ago
energy: 3                    1 is a cushion, 3 is a border collie
alone: 5 hours               the longest it can be alone
kids: any - Why.             any, no, or an age such as 8+
dogs: yes - Why.             yes, ask, or no
cats: yes - Why.             yes, ask, or no
yard: needed                 needed, nice, or no
fee: 200
line: His nose is in charge. He is just the driver.
photo: Alt text of photo 1. Add 1 line like this for each photo.
---
The story. An empty line starts a new paragraph.

## A day
6:30-7:30 walk: Reading the news
13:10-13:25 bark: The mail
```

The notes on the right are only here, so leave them out of the file. The kinds in a day are `walk`, `nap`, `meal`, `play`, `bark`, `meds`, and `people`, between 6 AM and 10 PM. The day is public, medicine included, so write there only what a visitor may know. Medical notes belong on the staff side.

For somebody who went home, use `went: 34 days ago` and `to: Moved in with 2 nurses who work nights.` instead.

**To replace an animal**

1. Change the text in its file. To change the address too, rename the file.
2. Put your photos anywhere outside the project, and run:

   ```bash
   pnpm photo otis photo1.jpg photo2.jpg --cutout otis.png --name "Otis"
   ```

   The first word is the file name without `.md`. This replaces the old pictures, makes every size, drops location data, and draws the share picture.
3. `--cutout` is the animal alone on a transparent background, standing or sitting with its whole body in the picture. On an iPhone or a Mac, hold or right-click the animal in Photos and pick Copy Subject. Without a cutout the photo hangs on the wall as a picture.
4. `--face 0.6,0,0.4,0.35` says where the head is in the cutout: left, top, width, and height, each from 0 to 1. That becomes the life-size face. For a sharper one, cut the head out of the biggest photo you have: `--close head.png --close-cm 14 --stands 36` (its real height, and the real height of the whole cutout, in cm).
5. Reload. The animal is new on the floor, in the list, on its page, in the share picture, in the sitemap, and in `/demo` after **More → Start the demo over**.

If you renamed an animal, delete the old `public/animals/<name>` folder and `sample/photos/<name>.json`. An animal that somebody has changed on the staff side belongs to staff, and its file is no longer read.

## How it works

- **True size.** 1 CSS variable, `--cm`, is 1 real centimeter. The floor, the boots, the door, and the sofa all use it. The life-size view measures the screen with a bank card, which is 85.6 mm wide.
- **Who is it for.** 5 questions and plain rules in `src/domain/match.ts`. No AI. Everybody stays in the list, and each animal says why it is where it is.
- **A day with.** `src/domain/day.ts` compares 2 days and names the times that don't fit.
- **Going home.** Staff marks an animal as adopted. Every open home page sees it within 15 seconds, the animal walks off, and its place stays empty for 1 day. Its page stays for good.
- **Without JavaScript** every public page can be read and every public form can be sent. The staff side needs JavaScript.

| Folder | What is in it |
| --- | --- |
| `src/domain` | Rules without a database: sizes, dates, matching, forms, CSV |
| `src/server` | Everything that touches the database, with the role check in `runStaff` |
| `src/components/site`, `src/components/staff` | The 2 sides |
| `src/demo` | The staff side for `/demo`, kept in `localStorage` |
| `src/styles` | `design-system.css` has the tokens, `site.css` and `staff.css` the 2 sides |
| `tests` | Tests on a real SQLite database with the real migrations |

### Roles

| | Owner | Staff | Shift lead |
| --- | --- | --- | --- |
| Animals, photos, medicine, needs | Yes | Yes | No |
| Applications and foster offers | Yes | Yes | No |
| Shifts and volunteers | Yes | No | Yes |
| People and invitations | Yes | No | No |

The server checks the role on every call. A removed person is out at once.

### Private things

- Requests and shifts open with a private link that has a random 128-bit token. Those pages aren't indexed, cached, or sent on as a referrer.
- When somebody applies again for the same animal, the first application changes. The old private link goes only to the email address, never to the screen.
- 90 days after an answer (`deleteDetailsAfterDays`), name, address, phone number, email, and answers are deleted the next time staff opens the list. The list says so.
- Rate limits count a hash with a salt that changes every day. IP addresses are never stored.
- CSV files are safe to open in a spreadsheet: a cell can't start a formula.

### Email

Every email is written in `src/server/emails.ts`, except the 2 codes, which Layerwise sends. At most `emailsPerDay` (100) go out in a day, counted in the database. Your Layerwise plan has its own limit, 20 a day on the Free plan. When an email can't go out, the action is still saved and the page says so. In the preview nothing is really sent: look in **Email → Local**.

There are no scheduled tasks. Shifts are made and old details deleted when somebody opens a page that needs it.

## Look

Bright daylight on a painted wall. Sky blue `#8fcdf2`, warm white `#fbf7ee`, black `#141210`, and poppy red `#d6301a`.

- Poppy is the leash. It marks where you are, how far you are, and the 1 thing to press.
- Animals stand on the bottom edge of the screen, because that is the floor. The menu is part of the floor.
- Names are Bagel Fat One, big. Everything else is Wix Madefor Text, never under 15 px.
- Square corners, 2 or 3 px black lines, flat color. No shadows, gradients, cards, icons, or emoji.
- Things move only when somebody drags, answers, or goes home, and not at all with reduced motion.
- Text is funny and honest, and it never begs. Numbers are numerals.

## Fonts

Both are in the project through Fontsource and served from your own site.

| Font | Used for | By | License |
| --- | --- | --- | --- |
| [Bagel Fat One](https://fonts.google.com/specimen/Bagel+Fat+One) | Names and headings | Kyungwon Kim, JAMO | [SIL Open Font License 1.1](https://openfontlicense.org) |
| [Wix Madefor Text](https://github.com/wix/wixmadefor) | Everything else | The Wix Madefor Project Authors | [SIL Open Font License 1.1](https://openfontlicense.org) |

## Photos

Every photo was cropped and saved in smaller sizes. For the animals on the floor, the boots, and the sofa, the background was removed. Light from the grass was taken out of the fur, and a few blades of grass and pieces of straw were removed. Logos and a name on work clothes were painted over in 3 staff photos. Where an original was too small for the life-size part, that close-up was enlarged 2 times with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN). The people and animals in the photos have nothing to do with the sample stories.

- **CC0** has no conditions.
- **CC BY** and **CC BY-SA** need the credit below, so keep this list, or your own version of it, if you keep the photos. Changed CC BY-SA photos, cutouts included, stay under the same license.
- **Shopify Some Rights Reserved** (Burst) allows free use, changes, and sharing, also commercial. You may not sell the photos themselves or use them to build a competing photo service.

| File in `public/` | Source | Author | License |
| --- | --- | --- | --- |
| animals/gravy, photo 1 | Wikimedia Commons: [Golden Retriever 2020 10](https://commons.wikimedia.org/wiki/File:Golden_Retriever_2020_10.jpg) | Johannnes89 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/gravy, photo 2 | Wikimedia Commons: [Golden Retriever 2020 5](https://commons.wikimedia.org/wiki/File:Golden_Retriever_2020_5.jpg) | Johannnes89 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/gravy, photo 3 | Wikimedia Commons: [Golden Retriever 2020 3](https://commons.wikimedia.org/wiki/File:Golden_Retriever_2020_3.jpg) | Johannnes89 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/gravy, photo 4 | Wikimedia Commons: [Golden Retriever 2020 9](https://commons.wikimedia.org/wiki/File:Golden_Retriever_2020_9.jpg) | Johannnes89 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/deputy, photo 1 | Burst: [dog-dressed-up](https://www.shopify.com/stock-photos/photos/dog-dressed-up) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/deputy, photo 2 | Burst: [pug-wearing-bow-tie](https://www.shopify.com/stock-photos/photos/pug-wearing-bow-tie) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/deputy, photo 3 | Burst: [dog-wearing-red-bow-tie](https://www.shopify.com/stock-photos/photos/dog-wearing-red-bow-tie) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/waylon, photo 1 | Burst: [husky-mixed-dog](https://www.shopify.com/stock-photos/photos/husky-mixed-dog) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/waylon, photo 2 | Burst: [dogs-wearing-bandanas](https://www.shopify.com/stock-photos/photos/dogs-wearing-bandanas) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/waylon, photo 3 | Burst: [dog-looking-up](https://www.shopify.com/stock-photos/photos/dog-looking-up) | Matthew Henry | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/beans, photo 1 | Burst: [brussels-griffon-dog-posing-for-his-portrait](https://www.shopify.com/stock-photos/photos/brussels-griffon-dog-posing-for-his-portrait) | Matthew Henry | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/beans, photo 2 | Burst: [puppy-on-fluffy-bed](https://www.shopify.com/stock-photos/photos/puppy-on-fluffy-bed) | Matthew Henry | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/beans, photo 3 | Burst: [puppy-sits-on-her-bed](https://www.shopify.com/stock-photos/photos/puppy-sits-on-her-bed) | Matthew Henry | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/dolly | Wikimedia Commons: [Dog at Nørre Vorupør Strand](https://commons.wikimedia.org/wiki/File:Dog_at_N%C3%B8rre_Vorup%C3%B8r_Strand.jpg) | W.carter | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/biscuit | Wikimedia Commons: [English Bulldog -Dog-220489-1280](https://commons.wikimedia.org/wiki/File:English_Bulldog_-Dog-220489-1280.jpg) | https://pixabay.com/pt/users/kaz-19203/ | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/ranger | Wikimedia Commons: [BobbyWonderful](https://commons.wikimedia.org/wiki/File:BobbyWonderful.jpg) | Jen Wong Hui Xian | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/moses, photo 1 | Wikimedia Commons: [3-BerneseMountainDogInGrass](https://commons.wikimedia.org/wiki/File:3-BerneseMountainDogInGrass.jpg) | FriendlyToaster | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| animals/moses, photo 2 | Wikimedia Commons: [2-BerneseMountainDogInGrass](https://commons.wikimedia.org/wiki/File:2-BerneseMountainDogInGrass.jpg) | FriendlyToaster | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| animals/moses, photo 3 | Wikimedia Commons: [1-BerneseMountainDogInGrass](https://commons.wikimedia.org/wiki/File:1-BerneseMountainDogInGrass.jpg) | FriendlyToaster | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| animals/static | Wikimedia Commons: [Border collie blue merle, lateral view](https://commons.wikimedia.org/wiki/File:Border_collie_blue_merle,_lateral_view.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/nacho | Wikimedia Commons: [Poodle posing in profile](https://commons.wikimedia.org/wiki/File:Poodle_posing_in_profile.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/tulip | Wikimedia Commons: [Spaniel bretón posing in the grass](https://commons.wikimedia.org/wiki/File:Spaniel_bret%C3%B3n_posing_in_the_grass.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/rooster | Wikimedia Commons: [Young Ibizan Hound posing in profile](https://commons.wikimedia.org/wiki/File:Young_Ibizan_Hound_posing_in_profile.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/casserole | Wikimedia Commons: [Leonese Mastiff posing in profile](https://commons.wikimedia.org/wiki/File:Leonese_Mastiff_posing_in_profile.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/pudding | Wikimedia Commons: [BrindlePitBullSitting](https://commons.wikimedia.org/wiki/File:BrindlePitBullSitting.jpg) | Jamie Lantzy | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| animals/huck, photo 1 | Wikimedia Commons: [Viljo koirarannalla 19](https://commons.wikimedia.org/wiki/File:Viljo_koirarannalla_19.jpg) | kallerna | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| animals/huck, photo 2 | Wikimedia Commons: [Viljo koirarannalla 11](https://commons.wikimedia.org/wiki/File:Viljo_koirarannalla_11.jpg) | kallerna | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| animals/loretta | Wikimedia Commons: [Собака бассет-хаунд](https://commons.wikimedia.org/wiki/File:%D0%A1%D0%BE%D0%B1%D0%B0%D0%BA%D0%B0_%D0%B1%D0%B0%D1%81%D1%81%D0%B5%D1%82-%D1%85%D0%B0%D1%83%D0%BD%D0%B4.jpg) | WhiteGuard | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/slim | Wikimedia Commons: [Greyhound walking and looking at the camera](https://commons.wikimedia.org/wiki/File:Greyhound_walking_and_looking_at_the_camera.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/otis | Wikimedia Commons: [Teckel - 39](https://commons.wikimedia.org/wiki/File:Teckel_-_39.jpg) | William Crochot (Medium69) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/cheddar-and-smoke | Wikimedia Commons: [Tabby cats of Ōizumi Ryokuchi Park, January 2019 - 8816](https://commons.wikimedia.org/wiki/File:Tabby_cats_of_%C5%8Cizumi_Ryokuchi_Park,_January_2019_-_8816.jpg) | Laitche | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/mabel | Wikimedia Commons: [Cat November 2010-1a](https://commons.wikimedia.org/wiki/File:Cat_November_2010-1a.jpg) | Alvesgaspar | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| animals/elvis | Wikimedia Commons: [Almost a Cat-astrophe! (5038611431)](https://commons.wikimedia.org/wiki/File:Almost_a_Cat-astrophe!_(5038611431).jpg) | Michael from Calgary, AB, Canada | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| animals/butter | Wikimedia Commons: [Golden tabby and white kitten n01](https://commons.wikimedia.org/wiki/File:Golden_tabby_and_white_kitten_n01.jpg) | Marie-Lan Nguyen | [CC BY 2.5](https://creativecommons.org/licenses/by/2.5) |
| animals/tater | Wikimedia Commons: [Kot na ulicy Dżakarty w Indonezji, 20220828 1651 1450](https://commons.wikimedia.org/wiki/File:Kot_na_ulicy_D%C5%BCakarty_w_Indonezji,_20220828_1651_1450.jpg) | Jakub Hałun | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/ruby, photo 1 | Wikimedia Commons: [Tabby kitten in Brastad looking at bug](https://commons.wikimedia.org/wiki/File:Tabby_kitten_in_Brastad_looking_at_bug.jpg) | W.carter | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/ruby, photo 2 | Wikimedia Commons: [Tabby kitten in Brastad](https://commons.wikimedia.org/wiki/File:Tabby_kitten_in_Brastad.jpg) | W.carter | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/grandpa-joe | Wikimedia Commons: [A cat in Saint Petersburg-2014-08-08](https://commons.wikimedia.org/wiki/File:A_cat_in_Saint_Petersburg-2014-08-08.jpg) | Alexey Komarov | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/marge, photo 1 | Wikimedia Commons: [Fat Cat (2572672369)](https://commons.wikimedia.org/wiki/File:Fat_Cat_(2572672369).jpg) | allen watkin from London, UK | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| animals/marge, photo 2 | Wikimedia Commons: [Fat Cat (3548889341)](https://commons.wikimedia.org/wiki/File:Fat_Cat_(3548889341).jpg) | allen watkin from London, UK | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| animals/marge, photo 3 | Wikimedia Commons: [Fat Cat (3653929366)](https://commons.wikimedia.org/wiki/File:Fat_Cat_(3653929366).jpg) | allen watkin from London, UK | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| animals/pearl | Wikimedia Commons: [Cats AUB033](https://commons.wikimedia.org/wiki/File:Cats_AUB033.jpg) | ولاء | Public domain |
| animals/gravel | Wikimedia Commons: [Cat in Piran, Slovenia, 20240504 1600 8594](https://commons.wikimedia.org/wiki/File:Cat_in_Piran,_Slovenia,_20240504_1600_8594.jpg) | Jakub Hałun | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| animals/zip, photo 1 | Burst: [black-and-white-kitten-licking-its-lips](https://www.shopify.com/stock-photos/photos/black-and-white-kitten-licking-its-lips) | Farah | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/zip, photo 2 | Burst: [brown-and-white-kitten-in-a-box](https://www.shopify.com/stock-photos/photos/brown-and-white-kitten-in-a-box) | Farah | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/licorice | Wikimedia Commons: [Wild black Rabbit (49875619437)](https://commons.wikimedia.org/wiki/File:Wild_black_Rabbit_(49875619437).jpg) | caroline legg | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| animals/waffles | Wikimedia Commons: [Heimtier 004 2023 08 26](https://commons.wikimedia.org/wiki/File:Heimtier_004_2023_08_26.jpg) | Friedrich Haag | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/hank | Wikimedia Commons: [Oryctolagus cuniculus Rcdo](https://commons.wikimedia.org/wiki/File:Oryctolagus_cuniculus_Rcdo.jpg) | JM Ligero Loarte | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) |
| animals/linda | Wikimedia Commons: [Chèvre (12)](https://commons.wikimedia.org/wiki/File:Ch%C3%A8vre_(12).jpg) | Gzen92 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/birdie | Burst: [white-golden-retriever-sat-on-door-step](https://www.shopify.com/stock-photos/photos/white-golden-retriever-sat-on-door-step) | Farah | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/sunny | Wikimedia Commons: [Happy dog at Anjuna Beach (Unsplash)](https://commons.wikimedia.org/wiki/File:Happy_dog_at_Anjuna_Beach_(Unsplash).jpg) | Samantha Scholl sauriel | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/frank | Wikimedia Commons: [Französische Bulldogge in Paris-20060505-RM-100032](https://commons.wikimedia.org/wiki/File:Franz%C3%B6sische_Bulldogge_in_Paris-20060505-RM-100032.jpg) | Reinhold Möller Ermell | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/cotton | Wikimedia Commons: [Happy white pomeranian](https://commons.wikimedia.org/wiki/File:Happy_white_pomeranian.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/dot | Burst: [one-eyed-cat](https://www.shopify.com/stock-photos/photos/one-eyed-cat) | Adam King | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| animals/fig | Wikimedia Commons: [Cat unsplash (2016 photo; cropped 2022)](https://commons.wikimedia.org/wiki/File:Cat_unsplash_(2016_photo;_cropped_2022).jpg) | Photo by Mikhail Vasilyev on Unsplash | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/earl | Burst: [boss-dog](https://www.shopify.com/stock-photos/photos/boss-dog) | Nichole Giese | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/domino | Wikimedia Commons: [Conejo común (Oryctolagus cuniculus), Tierpark Hellabrunn, M](https://commons.wikimedia.org/wiki/File:Conejo_com%C3%BAn_(Oryctolagus_cuniculus),_Tierpark_Hellabrunn,_M%C3%BAnich,_Alemania,_2012-06-17,_DD_02.JPG) | Diego Delso | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| animals/clementine | Wikimedia Commons: [Cat Orange and White](https://commons.wikimedia.org/wiki/File:Cat_Orange_and_White.jpg) | PersianDutchNetwork | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| animals/mop | Wikimedia Commons: [ShihTzu with his tennis ball](https://commons.wikimedia.org/wiki/File:ShihTzu_with_his_tennis_ball.jpg) | Joselodos | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| animals/cocoa | Burst: [a-woman-hugs-a-small-brown-puppy-outdoors](https://www.shopify.com/stock-photos/photos/a-woman-hugs-a-small-brown-puppy-outdoors) | Farah | [Shopify Some Rights Reserved](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) |
| animals/hershel | Nappy: [Nappy EcmVyZR1rHScsXoZMwNow](https://nappy.co/photo/EcmVyZR1rHScsXoZMwNow) | `@Planetnehemiah` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| scene/boots | Wikimedia Commons: [Combat boots IMGP8975](https://commons.wikimedia.org/wiki/File:Combat_boots_IMGP8975.jpg) | Nikodem Nijaki | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| scene/sofa | Wikimedia Commons: [Sofa MET DP221862](https://commons.wikimedia.org/wiki/File:Sofa_MET_DP221862.jpg) | John Henry Belter | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| scene/door | Wikimedia Commons: [Lakeside Door (Unsplash)](https://commons.wikimedia.org/wiki/File:Lakeside_Door_(Unsplash).jpg) | Jason Rosewell jasonrosewell | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) |
| scene/feed-store | Wikimedia Commons: [Wintersburg-Feed Store](https://commons.wikimedia.org/wiki/File:Wintersburg-Feed_Store.jpg) | Marine 69-71 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| scene/foster | Nappy: [Nappy x96_jjFlHJD0HHKWr4G59](https://nappy.co/photo/x96_jjFlHJD0HHKWr4G59) | `@Planetnehemiah` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| scene/volunteer | Nappy: [Nappy AZ71lUI_RVkxjq6n5AinK](https://nappy.co/photo/AZ71lUI_RVkxjq6n5AinK) | `@Planetnehemiah` | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| staff/walt | Wikimedia Commons: [Seattle Tilth Harvest Fair - man with goat](https://commons.wikimedia.org/wiki/File:Seattle_Tilth_Harvest_Fair_-_man_with_goat.jpg) | Joe Mabel | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| staff/renee | Wikimedia Commons: [A real page turner...](https://commons.wikimedia.org/wiki/File:A_real_page_turner....jpg) | dregsplod from Tulsa, Oklahoma, USA | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| staff/theo | Wikimedia Commons: [Benedikt Spether](https://commons.wikimedia.org/wiki/File:Benedikt_Spether.jpg) | Benedikt Spether | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) |
| staff/marcus | Wikimedia Commons: [A park volunteer visiting with a sled dog in the kennels (e191520b-6a4f-45b3-802a-dcab6e459248)](https://commons.wikimedia.org/wiki/File:A_park_volunteer_visiting_with_a_sled_dog_in_the_kennels_(e191520b-6a4f-45b3-802a-dcab6e459248).jpg) | Mary Lewandowski | Public domain |
| staff/joy | Wikimedia Commons: [Woman child petting goat](https://commons.wikimedia.org/wiki/File:Woman_child_petting_goat.jpg) | Stamford Museum & Nature Center | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |

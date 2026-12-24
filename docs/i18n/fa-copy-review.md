# Persian copy review

160 items covering 227 of the app's 1189 Persian strings (commit 5f540ee). Nothing in the app has changed yet.

Fix = wrong meaning, misleading or broken Persian. Better = understandable but translated. Taste = your call.

Proposals keep the app's current voice: written Persian, تو, short lines. Placeholders such as {n} are untouched. "…" means only that part of a longer text changes.

To answer: "all Fix", "all except S5, C9", or "D2: your own wording".

## Decisions behind the proposals

1. The robotic narrator. "سیستم ثبت کرد / پذیرفت / اجازه می‌دهد" is dropped everywhere except the Sovereign ceremony, where a game-like System fits. Say so if you want it back as a character.
2. The graveyard. The name گورستان stays; the funeral wording around it (به خاک سپردن، آرام گرفتن، زنده کردن) goes.
3. روزنوشت for Diary is not flagged: it is correct and short, but خاطرات is what most people say. Changing it touches 13 strings.
4. کار عمیق, زنجیره and پیمان are kept: they read naturally.

| Domain | Items | Fix |
|---|---|---|
| D. Diary, moods and time capsules | 32 | 5 |
| S. Celebrations, streaks and achievements | 54 | 20 |
| N. Notifications and unlock messages | 12 | 4 |
| C. Challenges and ready-made challenges | 40 | 13 |
| T. Tasks, promises and habits | 15 | 6 |
| X. System and settings | 7 | 2 |

## D. Diary, moods and time capsules

### D1 · Fix · Mood label

| English | Current | Proposed |
|---|---|---|
| Loved | دوست‌داشتنی | دلگرم |

**Why:** "دوست‌داشتنی" means lovable or cute. It describes a thing, not a person who felt loved.

### D2 · Better · Mood label

| English | Current | Proposed |
|---|---|---|
| Heavy | سنگین | گرفته |

**Why:** "سنگین" said of a person means dignified or aloof. The idiom for this feeling is "دلم گرفته".

### D3 · Better · Mood label

| English | Current | Proposed |
|---|---|---|
| Rough | سخت | به‌هم‌ریخته |

**Why:** "سخت" fits an exam or a task. Nobody answers "حالت چطور است؟" with it.

### D4 · Better · Mood label

| English | Current | Proposed |
|---|---|---|
| Bright | روشن و خوش | سرحال |

**Why:** "روشن و خوش" is a gloss of the English word, two adjectives glued together. "سرحال" is the everyday word.

### D5 · Better · Mood screen title (two lines)

| English | Current | Proposed |
|---|---|---|
| How are you, | حالت چطور است، | همین حالا |
| right now? | همین حالا؟ | حالت چطور است؟ |

**Why:** Persian puts the time first. The current order leaves "همین حالا؟" hanging as an afterthought.

### D6 · Better · Mood words

| English | Current | Proposed |
|---|---|---|
| Mood | حال | حال‌وهوا |
| Clear mood | پاک کردن حال | برداشتن حال‌وهوا |
| Mood Tagging | ثبت حال | ثبت حال‌وهوا |
| Tag how a diary entry felt. | حالِ هر روزنوشت را ثبت کن. | کنار هر نوشته بگو آن روز چه حالی داشتی. |

**Why:** "حال" alone is thin as a label, and "پاک کردن حال" does not mean anything.

### D7 · Better · Mood link on the page

| English | Current | Proposed |
|---|---|---|
| add a feeling | یک حس اضافه کن | حالت را ثبت کن |

**Why:** "یک حس اضافه کن" sounds like adding an item to a list.

### D8 · Fix · Prompt, Loved

| English | Current | Proposed |
|---|---|---|
| Loved. Who or what brought that? | دوست‌داشتنی بود. از چه یا چه کسی؟ | حس کردی دوستت دارند. این حس از کجا آمد؟ |

**Why:** Same "lovable" mistake, and "از چه یا چه کسی؟" is a broken question.

### D9 · Better · Prompt, Heavy

| English | Current | Proposed |
|---|---|---|
| Heavy. What’s sitting on you tonight? | سنگین است. امشب چه چیزی روی دلت مانده؟ | دلت گرفته. امشب چه چیزی آزارت می‌دهد؟ |

**Why:** "سنگین است." has no subject, so the reader wonders what is heavy.

### D10 · Better · Prompt, Heavy

| English | Current | Proposed |
|---|---|---|
| What might help, even a little? | چه چیزی شاید کمی کمک کند؟ | چه چیزی می‌تواند حالت را، حتی کمی، بهتر کند؟ |

**Why:** "چه چیزی شاید کمی کمک کند؟" follows English word order, and it is not clear what is being helped.

### D11 · Better · Prompt, Rough

| English | Current | Proposed |
|---|---|---|
| What weighed on today? | امروز چه چیزی سنگینی کرد؟ | امروز چه چیزی اذیتت کرد؟ |

**Why:** "سنگینی کرد" needs something to weigh on (روی دلت). Alone it is unfinished.

### D12 · Better · Prompt, Rough

| English | Current | Proposed |
|---|---|---|
| What do you want to set down? | چه چیزی را می‌خواهی زمین بگذاری؟ | چه باری را می‌خواهی زمین بگذاری؟ |

**Why:** "زمین گذاشتن" only becomes a figure of speech with "بار". Without it, it means putting an object on the floor.

### D13 · Better · Prompt, Calm

| English | Current | Proposed |
|---|---|---|
| What gave you a moment of quiet? | چه چیزی یک لحظه آرامش داد؟ | کجای امروز یک نفس راحت کشیدی؟ |

**Why:** "یک لحظه آرامش داد" is missing "to whom". "نفس راحت کشیدن" is the idiom.

### D14 · Better · Prompt, Calm

| English | Current | Proposed |
|---|---|---|
| What felt steady today? | امروز چه چیزی سر جایش بود؟ | امروز چه چیزی خیالت را راحت کرد؟ |

**Why:** "سر جایش بود" means "was in its place", like a parked car.

### D15 · Better · Prompts

| English | Current | Proposed |
|---|---|---|
| What do you want to remember about this one? | از امروز چه چیزی یادت بماند؟ | دوست داری از امروز چه چیزی یادت بماند؟ |
| Anything you want to keep from today? | از امروز چیزی هست که بخواهی نگه داری؟ | از امروز چیزی هست که نخواهی یادت برود؟ |

**Why:** The first drops "do you want" and reads cut off. The second says "keep" as if it were an object.

### D16 · Better · Diary prompt

| English | Current | Proposed |
|---|---|---|
| What’s on your mind? | چه در سرت می‌گذرد؟ | به چه فکر می‌کنی؟ |

**Why:** "چه در سرت می‌گذرد؟" can sound suspicious, as in "what are you up to?".

### D17 · Better · Empty page placeholder

| English | Current | Proposed |
|---|---|---|
| Start where you are… | از همین‌جا که هستی شروع کن… | از هر چه در ذهنت هست شروع کن… |

**Why:** "از همین‌جا که هستی" reads as a physical place.

### D18 · Fix · Empty diary button

| English | Current | Proposed |
|---|---|---|
| Write today's entry | نوشتنِ امروز | امروز را بنویس |

**Why:** "نوشتنِ امروز" means "the writing of today". It is not a button.

### D19 · Better · Diary button

| English | Current | Proposed |
|---|---|---|
| Add another moment | یک لحظهٔ دیگر اضافه کن | باز هم بنویس |

**Why:** "یک لحظهٔ دیگر" is heard as "one more second".

### D20 · Better · After saving

| English | Current | Proposed |
|---|---|---|
| Kept | ماند | ذخیره شد |
| Kept. | ماندگار شد. | به یادگار ماند. |

**Why:** A bare "ماند" just means "it stayed". "به یادگار ماند" carries the feeling of a kept memory.

### D21 · Fix · Diary greeting, after 18:00

| English | Current | Proposed |
|---|---|---|
| Good evening | شب بخیر | وقت بخیر |

**Why:** "شب بخیر" is what you say when leaving or going to sleep. Here it greets you as you arrive.

### D22 · Better · Diary greeting, 12:00 to 18:00

| English | Current | Proposed |
|---|---|---|
| Good afternoon | عصر بخیر | روز بخیر |

**Why:** The app shows this from noon. "عصر بخیر" is too early at 12:30.

### D23 · Better · Mood picker help

| English | Current | Proposed |
|---|---|---|
| Optional. A vibe to skim past entries by later. | اختیاری. بعدها نوشته‌ها را با همین حال‌وهوا مرور می‌کنی. | اختیاری است. بعدها کمک می‌کند نوشته‌هایت را از روی حال آن روز پیدا کنی. |

**Why:** "با همین حال‌وهوا مرور می‌کنی" says you will be in the same mood later, which is not the meaning.

### D24 · Better · Entry date help

| English | Current | Proposed |
|---|---|---|
| Backdate a memory to the day it actually happened. | خاطره را به همان روزی ببر که اتفاق افتاده. | اگر خاطره مال روز دیگری است، تاریخ همان روز را بگذار. |

**Why:** "خاطره را به همان روزی ببر" is word for word.

### D25 · Fix · Time capsule opened (toast)

| English | Current | Proposed |
|---|---|---|
| The past version of you left this behind. | خودِ گذشته‌ات این را جا گذاشته. | این را خودت، آن روزها، برایت گذاشته‌ای. |

**Why:** "جا گذاشته" means forgot it by accident, like an umbrella on a bus. The capsule was left on purpose.

### D26 · Better · Time capsule opened (toast)

| English | Current | Proposed |
|---|---|---|
| Memory retrieved. Handle with care. | خاطره برگشت. با احتیاط بازش کن. | این هم خاطره‌ات. مراقبش باش. |

**Why:** "خاطره برگشت" is odd, and "با احتیاط بازش کن" appears after it is already open.

### D27 · Better · Time capsule opened (toast)

| English | Current | Proposed |
|---|---|---|
| Time moved. So did you. | زمان گذشت. تو هم جلو رفتی. | زمان گذشت. تو هم عوض شدی. |

**Why:** "تو هم جلو رفتی" sounds like you moved forward in a queue.

### D28 · Better · Time capsule opened (toast)

| English | Current | Proposed |
|---|---|---|
| Some things are worth the patience. | بعضی چیزها ارزش صبر را دارند. | بعضی چیزها ارزش صبر کردن دارند. |

**Why:** "ارزش صبر را دارند" is a calque of "worth the patience".

### D29 · Better · Seal date screen

| English | Current | Proposed |
|---|---|---|
| When shall we meet? | کی دوباره ببینیمش؟ | دیدار بعدی، چه روزی؟ |

**Why:** Written "کی" is read first as "who", so the title looks like "who will see it again?".

### D30 · Better · Seal date screen

| English | Current | Proposed |
|---|---|---|
| Select the specific date this note will resurface. | تاریخی را انتخاب کن که این یادداشت دوباره پیدا شود. | روزی را انتخاب کن که این یادداشت دوباره باز شود. |

**Why:** "دوباره پیدا شود" describes a lost thing being found.

### D31 · Better · Seal date counter

| English | Current | Proposed |
|---|---|---|
| Day of patience | روز صبر | روز تا باز شدن |
| Days of patience | روز صبر | روز تا باز شدن |

**Why:** "۳۰ روز صبر" sounds like a sentence to serve, not a countdown.

### D32 · Better · Seal date error

| English | Current | Proposed |
|---|---|---|
| Cannot seal a note in the past | نمی‌شود یادداشت را در گذشته مهروموم کرد | تاریخ باز شدن باید بعد از امروز باشد |

**Why:** "در گذشته مهروموم کرد" reads like time travel. Say what to fix instead.


## S. Celebrations, streaks and achievements

### S1 · Fix · Praise (achievement and Pact)

| English | Current | Proposed |
|---|---|---|
| You earned this. | حقت بود. | خودت به دستش آوردی. |
| Level {level}. Tiers held. You earned that. | سطح {level}. نگهش داشتی؛ حقت بود. | سطح {level}. سختی‌اش کم نشد، چون از پسش برمی‌آیی. |

**Why:** On its own, "حقت بود" is what people say to mean "serves you right". It is the wrong line for a celebration.

### S2 · Fix · Achievement buttons

| English | Current | Proposed |
|---|---|---|
| I WON'T (under "هدرش نده.") | نمی‌دهم | هدرش نمی‌دهم |
| I WON'T (under "رو برنگردان" (Clean Record)) | نمی‌دهم | حواسم هست |

**Why:** One English button sits under two different lines. "نمی‌دهم" ("I won't give") is broken under the first and wrong under the second.

**Note:** Needs a small code change: the two screens must stop sharing one string.

### S3 · Fix · Achievement line

| English | Current | Proposed |
|---|---|---|
| Most people don't. (only in Risen, after "برگشتی.") | بیشتر آدم‌ها به اینجا نمی‌رسند. | بیشتر آدم‌ها برنمی‌گردند. |

**Why:** The current line is right when Challenges opens, but it is reused after "برگشتی.", where it should say that most people do not come back.

**Note:** Needs a small code change: the two screens must stop sharing one string.

### S4 · Fix · All habits done, headline

| English | Current | Proposed |
|---|---|---|
| Day Conquered. | روز فتح شد. | امروز مال تو بود. |

**Why:** "روز فتح شد" is a calque. In Persian you conquer a castle or a peak, not a day.

### S5 · Better · All habits done, second line

| English | Current | Proposed |
|---|---|---|
| the sun has set on this one. | آفتاب این روز غروب کرد. | آفتاب هم با خیال راحت غروب کرد. |

**Why:** "آفتابِ ... غروب کرد" is an image for the end of a life or an era, too dark for a win.

### S6 · Fix · Challenges tab opens

| English | Current | Proposed |
|---|---|---|
| earned, not given. | به‌دست‌آوردنی، نه دادنی. | کسی به تو نداد؛ خودت به دستش آوردی. |

**Why:** "به‌دست‌آوردنی، نه دادنی" copies the English grammar and is hard to understand.

### S7 · Fix · Sovereign theme ceremony

| English | Current | Proposed |
|---|---|---|
| The System acknowledges its Sovereign. | سیستم فرمانروای خود را به رسمیت می‌شناسد. | سیستم، فرمانروایش را شناخت. |

**Why:** "به رسمیت می‌شناسد" is what governments do to other governments.

### S8 · Better · Sovereign theme ceremony

| English | Current | Proposed |
|---|---|---|
| You did not stop. | دست نکشیدی. | کم نیاوردی. |

**Why:** "دست نکشیدی" is correct but flat. "کم نیاوردن" is the idiom for lasting to the end.

### S9 · Fix · Back after 5+ days away

| English | Current | Proposed |
|---|---|---|
| Absence logged. The system waited. | نبودنت ثبت شد. سیستم منتظر ماند. | چند روزی نبودی. جایت خالی بود. |

**Why:** "نبودنت ثبت شد" sounds like a school attendance sheet.

### S10 · Better · Back after 3+ days away

| English | Current | Proposed |
|---|---|---|
| You came back. That is being noted. | برگشتی. این هم ثبت می‌شود. | برگشتی. همین خودش خیلی است. |

**Why:** "این هم ثبت می‌شود" sounds like a threat, not a welcome.

### S11 · Fix · Task saved with no text

| English | Current | Proposed |
|---|---|---|
| You created nothing. The system accepted it. Some days are like that. | چیزی ننوشتی. سیستم پذیرفت. بعضی روزها همین‌طورند. | چیزی ننوشتی. عیبی ندارد؛ بعضی روزها همین‌طورند. |

**Why:** "سیستم پذیرفت" kills the joke. It sounds like a form was submitted.

### S12 · Fix · Pact made easier

| English | Current | Proposed |
|---|---|---|
| Difficulty lowered. The system accepts this. | آسان‌تر شد. سیستم می‌پذیرد. | آسان‌ترش کردی. هیچ ایرادی ندارد. |

**Why:** The same robotic "سیستم می‌پذیرد", at a moment that needs warmth.

### S13 · Fix · Pact made easier

| English | Current | Proposed |
|---|---|---|
| Recalibrated. No shame in knowing your limits. | از نو تنظیم شد. شناختن حدِ خود عیب نیست. | سبک‌ترش کردی. شناختن توان خودت عیب نیست. |

**Why:** "حدِ خود را شناختن" is close to "حد خودت را بدان", a put-down meaning "know your place".

### S14 · Better · Pact made smaller

| English | Current | Proposed |
|---|---|---|
| Scope reduced. Focus narrowed. | دامنه کوچک‌تر شد، تمرکز بیشتر. | کوچک‌ترش کردی تا بهتر تمرکز کنی. |

**Why:** "دامنه کوچک‌تر شد" is project-management language.

### S15 · Better · 60 days

| English | Current | Proposed |
|---|---|---|
| Sixty days at eighty-five. The work is no longer effortful. | شصت روز بالای هشتادوپنج. دیگر زحمتی ندارد. | شصت روز با قدرت بالای ۸۵. دیگر برایت زحمتی ندارد. |

**Why:** "بالای هشتادوپنج" of what? The reader cannot tell it is the strength score.

### S16 · Better · 30 days

| English | Current | Proposed |
|---|---|---|
| Thirty days. The pattern is holding. | سی روز. الگو جا افتاده است. | سی روز شد. دیگر جا افتاده. |

**Why:** "الگو" makes people think of a sewing pattern or a role model.

### S17 · Better · First habit

| English | Current | Proposed |
|---|---|---|
| One habit. That's how everything starts. | یک عادت. همه‌چیز همین‌طور شروع می‌شود. | همین یک عادت. همه‌چیز از همین‌جا شروع می‌شود. |

**Why:** "یک عادت. همه‌چیز همین‌طور شروع می‌شود" keeps the English rhythm and loses the push.

### S18 · Better · 50 tasks done

| English | Current | Proposed |
|---|---|---|
| 50 down. You're not just planning anymore. | ۵۰ کار انجام شد. دیگر فقط برنامه نمی‌ریزی. | ۵۰ کار تمام شد. دیگر فقط اهل حرف نیستی، اهل عملی. |

**Why:** "دیگر فقط برنامه نمی‌ریزی" is flat. "اهل حرف / اهل عمل" is the ready-made Persian contrast.

### S19 · Better · First task

| English | Current | Proposed |
|---|---|---|
| First task captured. The list begins. | اولین کار ثبت شد. فهرست شروع شد. | اولین کار را نوشتی. شروع شد. |

**Why:** "فهرست شروع شد" is odd: lists do not start in Persian.

### S20 · Better · Old task picked up again

| English | Current | Proposed |
|---|---|---|
| Reclaimed. The drift ends. | دوباره به دستش گرفتی. | دوباره دست به کار شدی. |

**Why:** "به دستش گرفتی" sounds like picking up an object.

### S21 · Better · Focus mode, end

| English | Current | Proposed |
|---|---|---|
| All clear. | همه تمام شد. | همه‌اش تمام شد. |
| That's {n} you won't carry into tomorrow. | {n} کار که دیگر به فردا نمی‌بری. | فردا {n} کار کمتر روی دوشت است. |

**Why:** "همه تمام شد" is ungrammatical, and "کار به فردا نمی‌بری" is a calque. "روی دوش" is the idiom.

### S22 · Fix · No habits today

| English | Current | Proposed |
|---|---|---|
| Nothing scheduled. The day is an open field. | برنامه‌ای نیست. روز، دشتِ باز است. | برنامه‌ای نداری. امروز دستت باز است. |

**Why:** "روز، دشتِ باز است" is a word-for-word metaphor that does not exist in Persian.

### S23 · Better · No habits today

| English | Current | Proposed |
|---|---|---|
| The schedule is clear. Use it wisely. | برنامه خالی است. خوب استفاده کن. | امروز برنامه‌ای نداری. قدرش را بدان. |

**Why:** "خوب استفاده کن" needs an object. "قدرش را بدان" is what people say.

### S24 · Better · No habits today

| English | Current | Proposed |
|---|---|---|
| No demands today. That's rare. | امروز کسی چیزی نمی‌خواهد. کم پیش می‌آید. | امروز کسی کاری به کارت ندارد. کم پیش می‌آید. |

**Why:** "کسی چیزی نمی‌خواهد" sounds like nobody wants to buy anything.

### S25 · Better · No habits today

| English | Current | Proposed |
|---|---|---|
| Empty day. Not every day needs a mission. | روز خالی. هر روز مأموریت نمی‌خواهد. | امروز خالی است. لازم نیست هر روز پر باشد. |

**Why:** "مأموریت" is a business trip or a military mission.

### S26 · Fix · Achievement name (RECIDIVIST)

| English | Current | Proposed |
|---|---|---|
| RECIDIVIST | تکرار | سابقه‌دار |

**Why:** "تکرار" means "repeat" and is also the label on repeating tasks. "سابقه‌دار" is exactly this word, with the same dark humour.

### S27 · Fix · Achievement name (THE LONG GAME)

| English | Current | Proposed |
|---|---|---|
| THE LONG GAME | بازی بلند | دوندهٔ ماراتن |

**Why:** "بازی بلند" makes people think of long passes in football.

### S28 · Fix · Achievement name (CLEARED)

| English | Current | Proposed |
|---|---|---|
| CLEARED | پشت سر گذاشته | راه باز شد |

**Why:** It is given when the Challenges tab opens, so it means "cleared to enter". "پشت سر گذاشته" says "left behind".

### S29 · Better · Achievement name (LAST SECOND)

| English | Current | Proposed |
|---|---|---|
| LAST SECOND | لحظهٔ آخر | دقیقهٔ ۹۰ |

**Why:** "دقیقهٔ نود" is the everyday idiom for finishing at the last moment.

### S30 · Better · Achievement name (RISEN)

| English | Current | Proposed |
|---|---|---|
| RISEN | برخاسته | ققنوس |

**Why:** "برخاسته" is bookish. The phoenix (ققنوس) is the Persian image for coming back from the ashes.

### S31 · Better · Achievement name (CENTURION)

| English | Current | Proposed |
|---|---|---|
| CENTURION | صدتایی | باشگاه صدتایی‌ها |

**Why:** "صدتایی" sounds like a pack of a hundred.

### S32 · Better · Achievement name (MOMENTUM)

| English | Current | Proposed |
|---|---|---|
| MOMENTUM | شتاب | روی دور |

**Why:** "شتاب" is the physics term (and the bank card network). "روی دور افتادن" is the idiom.

### S33 · Better · Achievement name (YOU WERE WATCHED)

| English | Current | Proposed |
|---|---|---|
| YOU WERE WATCHED | دیده شدی | زیر نظر بودی |

**Why:** "دیده شدی" means "you got noticed" and loses the slightly eerie tone.

### S34 · Better · First challenge done

| English | Current | Proposed |
|---|---|---|
| The first one is always the hardest. | اولی همیشه سخت‌ترین است. | همیشه اولی از همه سخت‌تر است. |

**Why:** "اولی همیشه سخت‌ترین است" uses the English superlative. "از همه سخت‌تر" is natural.

### S35 · Better · Risen, last line

| English | Current | Proposed |
|---|---|---|
| That is being noted. | ثبت شد. | این یادمان می‌ماند. |

**Why:** "ثبت شد" is the message you see after submitting a form.

### S36 · Better · Last-second finish

| English | Current | Proposed |
|---|---|---|
| Some people need the wall to move. | بعضی‌ها تا به دیوار نرسند راه نمی‌افتند. | بعضی‌ها تا کارد به استخوانشان نرسد، تکان نمی‌خورند. |

**Why:** "به دیوار رسیدن" is not a Persian idiom. "کارد به استخوان رسیدن" is.

### S37 · Better · Early finish

| English | Current | Proposed |
|---|---|---|
| That is not discipline. | این نظم نیست. | اسم این نظم نیست. |
| That is hunger. | عطش است. | اسمش عطش است. |
| There is a difference. | این دو فرق دارند. | این دو یکی نیستند. |

**Why:** Three clipped literal lines: "عطش است." has no subject.

### S38 · Better · First failure, second line

| English | Current | Proposed |
|---|---|---|
| has a file that looks like this. | پرونده‌ای شبیه این دارد. | از این شکست‌ها در کارنامه‌اش دارد. |

**Why:** "پرونده" sounds like a police or court file. The line before it ("هر کسی که چیزی ساخته") stays.

### S39 · Better · Trying again

| English | Current | Proposed |
|---|---|---|
| You chose to try again. | خواستی دوباره امتحان کنی. | تصمیم گرفتی دوباره شروع کنی. |
| The system noted it. | سیستم ثبتش کرد. | این تصمیم یادمان می‌ماند. |

**Why:** "خواستی امتحان کنی" suggests you wanted to but did not. "سیستم ثبتش کرد" is robotic.

### S40 · Better · Second failure

| English | Current | Proposed |
|---|---|---|
| You knew what this was. | می‌دانستی چیست. | می‌دانستی با چه طرفی. |

**Why:** "می‌دانستی چیست" is a plain dictionary rendering. "با چه طرفی" carries the challenge.

### S41 · Better · Third failure

| English | Current | Proposed |
|---|---|---|
| The pattern is yours to interpret. | معنی این الگو را خودت باید پیدا کنی. | اینکه چرا، خودت بهتر می‌دانی. |

**Why:** "معنی این الگو را پیدا کنی" sounds like an IQ test.

### S42 · Better · Clean Record

| English | Current | Proposed |
|---|---|---|
| Don't look away now. | حالا رو برنگردان. | حالا حواست را پرت نکن. |

**Why:** "رو برنگردان" means turning your face away from a person, a rejection.

### S43 · Fix · Restored a deleted challenge

| English | Current | Proposed |
|---|---|---|
| That takes more honesty than it sounds. | این بیشتر از آنچه به نظر می‌رسد صداقت می‌خواهد. | آدم باید با خودش خیلی روراست باشد که برگردد. |

**Why:** "این بیشتر از آنچه به نظر می‌رسد صداقت می‌خواهد" is the English sentence with Persian words.

### S44 · Better · Fifth challenge

| English | Current | Proposed |
|---|---|---|
| Whether it stands is still unknown. | اینکه سرپا بماند، هنوز معلوم نیست. | تا ببینیم سرپا می‌ماند یا نه. |

**Why:** "اینکه سرپا بماند، هنوز معلوم نیست" is news-report language.

### S45 · Fix · Two finished in a week

| English | Current | Proposed |
|---|---|---|
| You are not stopping. | دست برنمی‌داری. | خیال ایستادن نداری. |
| Good. | خوب است. | همین‌طور ادامه بده. |

**Why:** "دست برنمی‌داری" is what you tell someone who keeps annoying you.

### S46 · Fix · 90-day challenge

| English | Current | Proposed |
|---|---|---|
| That is rare. That is real. | کمیاب است و واقعی. | این کار هر کسی نیست. |

**Why:** "کمیاب است و واقعی" is a direct translation. Goods are "کمیاب", achievements are not.

### S47 · Better · 90-day challenge

| English | Current | Proposed |
|---|---|---|
| You held onto something most people drop in the first week. | چیزی را نگه داشتی که بیشتر آدم‌ها هفتهٔ اول رها می‌کنند. | پای چیزی ماندی که بیشتر آدم‌ها همان هفتهٔ اول رهایش می‌کنند. |

**Why:** "چیزی را نگه داشتی" is holding an object. "پای چیزی ماندن" is commitment.

### S48 · Fix · Graveyard achievement

| English | Current | Proposed |
|---|---|---|
| You remember all of them. | همه‌شان را یادت هست. | همه‌شان یادت هست. |

**Why:** Grammar mistake: "را" cannot go with "یادت هست".

### S49 · Fix · Pact, next step

| English | Current | Proposed |
|---|---|---|
| Go Deeper | عمیق‌تر برو | سخت‌ترش کن |
| Finished well ahead of schedule. Going deeper is on the table. | خیلی زودتر از موعد تمام کردی. می‌توانی عمیق‌تر بروی. | خیلی زودتر از موعد تمام کردی. می‌توانی سخت‌ترش کنی. |

**Why:** "عمیق‌تر برو" sounds like diving instructions. The new wording also pairs with "سبک‌ترش کن".

### S50 · Better · Pact, next step

| English | Current | Proposed |
|---|---|---|
| Hold | همین را نگه دار | همین‌طور ادامه بده |
| Existing load eases to make room | بار فعلی سبک‌تر می‌شود تا جا باز شود | عادت‌های قبلی کمی سبک‌تر می‌شوند تا جا باز شود |

**Why:** "بار فعلی" sounds like cargo or an electrical load.

### S51 · Better · Pact missed narrowly

| English | Current | Proposed |
|---|---|---|
| Close. Same target is worth another attempt. | نزدیک بود. همین هدف ارزش یک تلاش دیگر را دارد. | چیزی نمانده بود. یک بار دیگر همین را امتحان کن. |

**Why:** "نزدیک بود" alone is what you say after almost having an accident.

### S52 · Better · Pact missed by a lot

| English | Current | Proposed |
|---|---|---|
| The gap was significant. Scaling back is the wise call. | فاصله زیاد بود. سبک‌تر کردنش عاقلانه است. | هنوز خیلی مانده بود. بهتر است سبک‌ترش کنی. |

**Why:** "فاصله زیاد بود" does not say distance from what.

### S53 · Better · Back after 3+ missed days

| English | Current | Proposed |
|---|---|---|
| You missed. You returned. The record continues. | جا انداختی و برگشتی. مسیر ادامه دارد. | چند روزی جا ماند، ولی برگشتی. ادامه بده. |

**Why:** "جا انداختی" without an object is unfinished: missed what?

### S54 · Fix · Ticking a past day

| English | Current | Proposed |
|---|---|---|
| The past was rewritten. The system permits this. | گذشته ویرایش شد. سیستم اجازه می‌دهد. | روز جامانده را هم ثبت کردی. اشکالی ندارد. |

**Why:** "سیستم اجازه می‌دهد" reads like a bank error message.


## N. Notifications and unlock messages

### N1 · Fix · Evening notification title (20:00)

| English | Current | Proposed |
|---|---|---|
| Before the sun sets | پیش از غروب | تا امروز تمام نشده |

**Why:** It is sent at 20:00, when the sun has often set. In Persian "پیش از غروب" is read literally, as a time.

### N2 · Better · Evening notification

| English | Current | Proposed |
|---|---|---|
| {titles} is still open — keep your {streak}-day run going, if you like. | «{titles}» هنوز مانده. اگر دوست داری، زنجیرهٔ {streak}روزه‌ات را نگه دار. | «{titles}» هنوز مانده. هنوز وقت هست زنجیرهٔ {streak}روزه‌ات را نگه داری. |

**Why:** "اگر دوست داری، ... نگه دار" sounds indifferent. "هنوز وقت هست" is gentle and still nudges.

### N3 · Fix · Evening reminder setting

| English | Current | Proposed |
|---|---|---|
| EVENING REMINDER | یادآوری عصر | یادآوری شب |
| A gentle nudge before the day ends if a habit run is still open. | اگر تا آخر روز عادتی نیمه‌کاره مانده باشد، آرام یادآوری می‌کند. | اگر تا ۸ شب عادتی مانده باشد، یک یادآوری کوچک می‌فرستد. |

**Why:** 8 pm is "شب", not "عصر". "آرام یادآوری می‌کند" is the calque of "gentle nudge".

### N4 · Fix · Time capsule notification

| English | Current | Proposed |
|---|---|---|
| A Time Capsule you sealed has been unlocked. | کپسول زمانی که مهروموم کرده بودی باز شد. | کپسول زمانت باز شد. وقتش رسیده بخوانی‌اش. |

**Why:** "کپسول زمانی که مهروموم کرده بودی" is first read as "the capsule, when you had sealed...". You have to read it twice.

### N5 · Better · Time capsule notification title

| English | Current | Proposed |
|---|---|---|
| A message from your past self is ready. | پیامی از خودِ گذشته‌ات آماده است. | یک پیام از گذشته داری. خودت فرستاده‌ای. |

**Why:** "خودِ گذشته‌ات" is the calque of "past self". Persian says it with "خودت".

### N6 · Better · Challenge deadline passed, with a consequence

| English | Current | Proposed |
|---|---|---|
| The line didn't hold. {punishment} | این چالش به آخر نرسید. {punishment} | این چالش به آخر نرسید. وقت تاوان است: {punishment} |

**Why:** Your own consequence text follows with nothing introducing it, so it reads as a stray sentence.

### N7 · Better · Task reminder

| English | Current | Proposed |
|---|---|---|
| Reminder for task due at {deadlineTime} | یادآوری کاری با مهلت {deadlineTime} | مهلت این کار ساعت {deadlineTime} است. |

**Why:** "یادآوری کاری با مهلت ۱۸:۳۰" is a stack of nouns, not a sentence.

### N8 · Better · Unlock message

| English | Current | Proposed |
|---|---|---|
| Several new things are available. | چند چیز تازه در دسترس است. | چند امکان تازه برایت باز شد. |
| New things unlocked | چیزهای تازه‌ای باز شد | امکانات تازه‌ای باز شد |

**Why:** "در دسترس است" and "چیزهای تازه" are the literal "available" and "things".

### N9 · Fix · Unlock message

| English | Current | Proposed |
|---|---|---|
| Your schedule runs in the background now. | برنامه‌ات حالا در پس‌زمینه اجرا می‌شود. | از این به بعد برنامه‌ات خودش پیش می‌رود. |

**Why:** "در پس‌زمینه اجرا می‌شود" is about software processes.

### N10 · Better · Unlock message

| English | Current | Proposed |
|---|---|---|
| Your day has shape — gaps can be filled smarter. | روزت شکل گرفته؛ فاصله‌ها را می‌شود هوشمندتر پر کرد. | روزت نظم گرفته. حالا می‌توانی از وقت‌های خالی‌اش بهتر استفاده کنی. |

**Why:** "فاصله‌ها را هوشمندتر پر کرد" could be about a form or a wall.

### N11 · Better · Unlock message

| English | Current | Proposed |
|---|---|---|
| You've been writing. There's more here now. | داری می‌نویسی. حالا چیزهای بیشتری اینجا هست. | اهل نوشتن شدی. چیزهای تازه‌ای اینجا برایت باز شد. |

**Why:** "داری می‌نویسی." states a fact at an odd moment and misses the praise.

### N12 · Better · Unlock message

| English | Current | Proposed |
|---|---|---|
| Some things keep coming back. You can automate them. | بعضی کارها مدام برمی‌گردند. می‌توانی خودکارشان کنی. | بعضی کارها هر بار تکرار می‌شوند. بگذار خودشان سر وقت بیایند. |

**Why:** "خودکارشان کنی" is technical, and "خودکار" also means a pen.


## C. Challenges and ready-made challenges

### C1 · Fix · Delete challenge, confirm button

| English | Current | Proposed |
|---|---|---|
| GONE. | برای همیشه. | بینداز دور. |

**Why:** The button says "forever", but the challenge only moves to the trash, where it stays for 30 days. It is wrong, not just stiff.

### C2 · Fix · Failed card, never started

| English | Current | Proposed |
|---|---|---|
| You drew this line and never stepped to it. Not once. | این خط را کشیدی و حتی یک بار هم سراغش نرفتی. | این چالش را ساختی و حتی یک بار هم سراغش نرفتی. |

**Why:** "خط" is the English image of a line. The Persian app says "چالش" everywhere else, so nobody knows which line.

### C3 · Better · Failed card

| English | Current | Proposed |
|---|---|---|
| The deadline came. The work didn’t. It happens — the day just gets away. | مهلت رسید و کار نرسید. پیش می‌آید؛ روز از دست آدم درمی‌رود. | مهلت تمام شد و کار نیمه‌تمام ماند. پیش می‌آید؛ گاهی روزها از دست آدم درمی‌روند. |

**Why:** "مهلت رسید و کار نرسید" copies the English wordplay, which does not work in Persian.

### C4 · Better · Failed card

| English | Current | Proposed |
|---|---|---|
| You meant to. The days ran out before you got back to it. | قصدش را داشتی. روزها پیش از آنکه برگردی تمام شد. | می‌خواستی برگردی سراغش، ولی وقت تمام شد. |

**Why:** "روزها پیش از آنکه برگردی تمام شد": English word order, and it does not say return to what.

### C5 · Better · Failed card

| English | Current | Proposed |
|---|---|---|
| Somewhere along the way this stopped being the thing. That’s allowed. | جایی در مسیر، دیگر اولویتت نبود. اشکالی ندارد. | وسط راه، دیگر برایت مهم نبود. اشکالی ندارد. |

**Why:** "جایی در مسیر" is a calque of "somewhere along the way".

### C6 · Better · Progress line

| English | Current | Proposed |
|---|---|---|
| On track · every remaining day counts. | در مسیر، هر روزِ مانده مهم است. | خوب پیش می‌روی، ولی دیگر یک روز هم جا نینداز. |
| On track · {slack}d of slack. | در مسیر، {slack} روز فرصت اضافه داری. | خوب پیش می‌روی؛ {slack} روز وقت اضافه داری. |

**Why:** "در مسیر" means physically on the way. The first line appears when there is no spare day left, so it should say so.

### C7 · Better · Progress line

| English | Current | Proposed |
|---|---|---|
| Behind · {remaining}d short at one a day. | عقبی، با روزی یکی، {remaining} روز کم می‌آوری. | عقب افتاده‌ای؛ با روزی یکی، {remaining} روز کم می‌آوری. |
| Awaiting first log. | منتظر اولین ثبت. | هنوز چیزی ثبت نکرده‌ای. |

**Why:** "عقبی" is chatty while the rest is written Persian. "منتظر اولین ثبت" is machine status text.

### C8 · Better · Main button

| English | Current | Proposed |
|---|---|---|
| LOG ONE | ثبت یکی | یکی ثبت کن |

**Why:** "ثبت یکی" is a noun phrase, like "registration of one".

### C9 · Fix · Second chance status

| English | Current | Proposed |
|---|---|---|
| On trial — resurrected, not yet settled. | در فرصت دوباره؛ هنوز تسویه نشده. | فرصت دوباره گرفته؛ تاوانش هنوز معلوم نیست. |

**Why:** "در فرصت دوباره؛ هنوز تسویه نشده" is unclear: settled with whom?

### C10 · Better · Graveyard buttons

| English | Current | Proposed |
|---|---|---|
| Bury it | به خاک بسپار | بفرستش گورستان |
| BURY THIS | به خاک سپردن | فرستادن به گورستان |
| Move to the graveyard — remembered, not gone. | به گورستان برود؛ به یاد می‌ماند. | پاک نمی‌شود؛ فقط از جلوی چشمت می‌رود. |
| Third burial | سومین خاک‌سپاری | سومین چالش در گورستان |

**Why:** "به خاک بسپار" is said of real funerals. Naming the place keeps the joke without the grief.

### C11 · Fix · Graveyard header

| English | Current | Proposed |
|---|---|---|
| {count} buried · remembered, not deleted | {count} چالش، به یاد مانده، نه پاک‌شده | {count} چالش اینجاست؛ هیچ‌کدام پاک نشده |

**Why:** "به یاد مانده، نه پاک‌شده" is two participles in a row and reads like broken Persian.

### C12 · Better · Graveyard, empty

| English | Current | Proposed |
|---|---|---|
| What you bury rests here. Not deleted — remembered. | آنچه به خاک می‌سپاری اینجا آرام می‌گیرد. پاک نمی‌شود، به یاد می‌ماند. | چالش‌هایی که کنار می‌گذاری اینجا می‌مانند. پاک نمی‌شوند. |
| Nothing buried yet. | هنوز چیزی به خاک نسپرده‌ای. | هنوز چیزی اینجا نیست. |

**Why:** "به خاک می‌سپاری ... آرام می‌گیرد" is the wording of a death notice.

### C13 · Better · Bring back a failed challenge

| English | Current | Proposed |
|---|---|---|
| Resurrect | زنده‌اش کن | برش گردان |
| One more attempt. | یک تلاش دیگر. | یک فرصت دیگر. |
| Complete resurrected | تمام کردن چالشِ زنده‌شده | تمام کردن چالشی که برش گرداندی |

**Why:** "زنده‌اش کن" and "چالشِ زنده‌شده" sound like first aid.

### C14 · Better · Rewards and penalties list

| English | Current | Proposed |
|---|---|---|
| CLAIMED | گرفته شد | گرفتی |
| PAID | ادا شد | پس دادی |
| {left} to claim | {left} برای گرفتن | {left} پاداش مانده |
| {left} to pay | {left} برای ادا کردن | {left} تاوان مانده |

**Why:** "ادا شد" is formal and "ادا" also means mimicry. The idiom is "تاوان پس دادن".

### C15 · Better · Rewards and penalties, settled

| English | Current | Proposed |
|---|---|---|
| The slate is clean. | حسابی باز نیست. | حسابت صاف است. |
| Every debt paid, every prize claimed. | همهٔ تاوان‌ها ادا و همهٔ پاداش‌ها گرفته شد. | همهٔ تاوان‌ها را دادی و همهٔ پاداش‌ها را گرفتی. |

**Why:** "حسابی باز نیست" can be read as "it is not properly open". "حسابت صاف است" is the idiom for "clean slate".

### C16 · Better · Message for the finish line

| English | Current | Proposed |
|---|---|---|
| From past you to future you. Opens the moment you cross the line. | از توِ امروز به توِ آینده. لحظه‌ای که به هدف برسی باز می‌شود. | از امروزِ خودت به فردای خودت. لحظه‌ای که به هدف برسی باز می‌شود. |

**Why:** "از توِ امروز به توِ آینده" cannot be read smoothly. "توِ" is not used in Persian.

### C17 · Better · Difficulty tag

| English | Current | Proposed |
|---|---|---|
| BRUTAL | سخت | طاقت‌فرسا |

**Why:** "سخت" is only "hard". The top level loses its bite.

### C18 · Fix · Preset category

| English | Current | Proposed |
|---|---|---|
| Declutter | خلوت کردن | خانه‌تکانی |

**Why:** "خلوت کردن" is first read as spending time alone with someone. "خانه‌تکانی" is the Persian word for a big clear-out.

### C19 · Better · Preset category

| English | Current | Proposed |
|---|---|---|
| Reset | از نو | شروع تازه |

**Why:** "از نو" is an adverb and cannot stand alone as a category name.

### C20 · Fix · Preset: Early Wake

| English | Current | Proposed |
|---|---|---|
| Early Wake | بیداری زود | سحرخیزی |

**Why:** "بیداری زود" is an invented phrase. Persian has a word for it.

### C21 · Fix · Preset: Fixed Wake

| English | Current | Proposed |
|---|---|---|
| Fixed Wake | بیداری ثابت | بیدار شدن سر ساعت |

**Why:** "بیداری ثابت" means "constant wakefulness", like a sleep disorder.

### C22 · Fix · Preset: Ghost Reach

| English | Current | Proposed |
|---|---|---|
| Ghost Reach | آدم‌های دورشده | یادی از قدیمی‌ها |
| Two weeks of reaching back to people you let drift. No agenda — just "I was thinking about you, here's why". … | … بدون درخواست؛ فقط «یادت افتادم، به این دلیل». بعضی‌ها جواب نمی‌دهند. آن هم چیزی به تو می‌گوید. | … بدون هیچ خواسته‌ای؛ فقط بگو یادش افتادی و چرا. بعضی‌ها جواب نمی‌دهند. آن هم خودش یک جواب است. |

**Why:** No one would text "یادت افتادم، به این دلیل". "آدم‌های دورشده" sounds sad rather than inviting.

### C23 · Fix · Preset: Ignore One Limit

| English | Current | Proposed |
|---|---|---|
| Ignore One Limit | یک مرز را نادیده بگیر | پا روی ترست بگذار |
| limit | مرز | ترس |
| Pick one limit you carry — a fear, an avoidance, a "I don't do that" — and act against it once today. … | … یکی از مرزهایت را انتخاب کن: یک ترس، یک فرار، یک «من اهلش نیستم». امروز یک بار خلافش عمل کن. | … یکی از ترس‌هایت را انتخاب کن، یا کاری که همیشه می‌گویی «من اهلش نیستم». امروز یک بار انجامش بده. |

**Why:** "مرز را نادیده گرفتن" now suggests violating someone's boundaries, the opposite of a brave act.

### C24 · Fix · Preset: The Quiet Feed

| English | Current | Proposed |
|---|---|---|
| The Quiet Feed | صفحهٔ ساکت | ترک اسکرول |
| No infinite-scroll apps. Thirty days. | سی روز بدون برنامه‌های بی‌انتها. | سی روز بدون اسکرول بی‌پایان. |
| Delete or block every infinite-scroll surface: TikTok, Reels, X, Reddit, YouTube Shorts. Thirty days. … | … روزهای ناموفق هم روزند؛ فقط صادقانه ثبتشان کن. | … روزهایی که نشد هم حساب‌اند؛ فقط صادقانه ثبتشان کن. |

**Why:** "برنامه‌های بی‌انتها" (endless apps) and "روزند" are not things people say.

### C25 · Fix · Preset: The Quiet Phone

| English | Current | Proposed |
|---|---|---|
| The Quiet Phone | گوشی ساکت | گوشی خلوت |

**Why:** "گوشی ساکت" is a phone on silent mode. The challenge is about removing apps.

### C26 · Fix · Preset: Inbox Zero

| English | Current | Proposed |
|---|---|---|
| Inbox Zero | ایمیل صفر | صندوق خالی |

**Why:** "ایمیل صفر" is word for word and does not say what is zero.

### C27 · Fix · Preset: Unfollow Fifty

| English | Current | Proposed |
|---|---|---|
| Cut fifty accounts that no longer earn the slot. | پنجاه حسابی را که دیگر جایشان اینجا نیست آنفالو کن. | پنجاه صفحه‌ای را که دیگر به دردت نمی‌خورند آنفالو کن. |
| Across every feed — Instagram, X, TikTok, YouTube — unfollow fifty accounts in a week. Anyone you wouldn't … | … آنچه می‌ماند، صفحه‌ات را از نو می‌چیند. | … با همان‌هایی که می‌مانند، صفحه‌ات خلوت‌تر و به‌دردبخورتر می‌شود. |

**Why:** "صفحه‌ات را از نو می‌چیند" says the leftovers rearrange your page by themselves.

### C28 · Better · Preset: News Blackout

| English | Current | Proposed |
|---|---|---|
| News Blackout | قطع خبر | بی‌خبری، خوش‌خبری |
| Thirty days off the news cycle. No headlines, no aggregators, no doom-scroll homepages. If something matters … | … اگر چیزی واقعاً مهم باشد، کسی به تو خواهد گفت. | … اگر چیزی واقعاً مهم باشد، خبرش به گوشت می‌رسد. |

**Why:** "قطع خبر" sounds like a network outage. The proverb "بی‌خبری، خوش‌خبری" says the idea of the challenge.

### C29 · Better · Preset: A Day of Silence

| English | Current | Proposed |
|---|---|---|
| A Day of Silence | یک روز سکوت | روزهٔ سکوت |

**Why:** "روزهٔ سکوت" is the set Persian expression for this practice.

### C30 · Better · Preset: The 30-Bag Purge

| English | Current | Proposed |
|---|---|---|
| The 30-Bag Purge | سی کیسه | خانه‌تکانی سی‌کیسه‌ای |

**Why:** "سی کیسه" alone gives no idea what the challenge is.

### C31 · Better · Preset: Eight Hours Dark

| English | Current | Proposed |
|---|---|---|
| Eight Hours Dark | هشت ساعت تاریکی | خواب سر ساعت |

**Why:** "هشت ساعت تاریکی" sounds like a power cut.

### C32 · Better · Preset: One Hour Phone

| English | Current | Proposed |
|---|---|---|
| One Hour Phone | یک ساعت گوشی | گوشی، فقط یک ساعت |

**Why:** "یک ساعت گوشی" can be read as an invitation to use the phone for an hour.

### C33 · Better · Preset: One Task First

| English | Current | Proposed |
|---|---|---|
| One Task First | اول همان یک کار | اول کار سخت |

**Why:** "اول همان یک کار" does not say which one. The bolder option is "قورباغه را قورت بده", the well-known book title.

### C34 · Better · Preset: The Nomad

| English | Current | Proposed |
|---|---|---|
| The Nomad | کوچ‌نشین | مسافر بی‌مقصد |
| Train or bus, no destination. Get off at random. | مترو یا اتوبوس، بدون مقصد. یک جا پیاده شو. | مترو یا اتوبوس، بدون مقصد. هر جا شد پیاده شو. |

**Why:** "کوچ‌نشین" is a tribal nomad with a herd. "یک جا پیاده شو" is unfinished.

### C35 · Better · Preset: Three Things Daily

| English | Current | Proposed |
|---|---|---|
| Three specific gratitudes. Nothing generic. | سه قدردانی مشخص. نه کلی‌گویی. | سه چیز مشخص که قدرشان را می‌دانی. کلی‌گویی نکن. |

**Why:** You cannot count "قدردانی". "سه قدردانی" is the English plural "gratitudes".

### C36 · Better · Preset: The Real Compliment

| English | Current | Proposed |
|---|---|---|
| "Nice shirt" doesn't count. "The way you handled that customer was patient and clear" does. Specificity is … | … «با آن مشتری صبور و روشن حرف زدی» | … «چقدر با حوصله جواب آن مشتری را دادی» |

**Why:** The sample compliment itself sounds translated. Nobody praises a friend with "صبور و روشن حرف زدی".

### C37 · Better · Preset: Listen Without Reply

| English | Current | Proposed |
|---|---|---|
| Twenty-one days of not interrupting, not formulating your response while they talk, not pivoting to your own … | … اگر این کار را کردی، متوجهش شو و از نو شروع کن. | … هر وقت مچ خودت را گرفتی، از نو شروع کن. |

**Why:** "متوجهش شو" is an odd order to give. "مچ خود را گرفتن" is the idiom for "catch yourself".

### C38 · Better · Preset: Voice, Not Text

| English | Current | Proposed |
|---|---|---|
| Pick someone every day and call them. Two minutes counts. The rule is voice — not video, not text. Some … | … هر دو خوب است. | … هیچ‌کدام اشکالی ندارد. |

**Why:** "هر دو خوب است" says it is good when people do not answer.

### C39 · Better · Preset: Early Wake

| English | Current | Proposed |
|---|---|---|
| A specific early wake time. Six AM is the baseline; pick five if you want it harder. Thirty days. The point … | … هدف پس گرفتن زمانی ساکت است، پیش از آنکه روز از تو چیزی بخواهد. اینکه با آن چه کنی، سؤال دیگری است. | … هدف این است که پیش از شلوغی روز، کمی وقت آرام برای خودت داشته باشی. اینکه با آن چه کنی، با خودت است. |

**Why:** "روز از تو چیزی بخواهد" and "سؤال دیگری است" are English figures of speech.

### C40 · Better · Preset: No-Spend Month

| English | Current | Proposed |
|---|---|---|
| Thirty days, only essentials: rent, groceries, transport, bills. Define what counts BEFORE day one — the grey … | … چالش در موارد مبهم از دست می‌رود. | … چالش معمولاً سر همین موارد مبهم خراب می‌شود. |

**Why:** "چالش از دست می‌رود" sounds like losing a person.


## T. Tasks, promises and habits

### T1 · Fix · Daily intent

| English | Current | Proposed |
|---|---|---|
| What's the intent? | قصدت چیست؟ | قرار است چه کار کنی؟ |
| Add an intent | قصد امروز را بنویس | قرار امروزت را بنویس |
| What's today for? | امروز برای چیست؟ | امروز قرار است چه کار کنی؟ |
| Edit intent. | ویرایش قصد. | ویرایش قرار. |
| Drop this intent? | این قصد کنار گذاشته شود؟ | این قرار را کنار می‌گذاری؟ |
| WAS INTENDED  ·  {done}/{total} | قصد آن روز: {done} از {total} | قرار آن روز: {done} از {total} |

**Why:** "قصدت چیست؟" is what a suspicious father asks a suitor. "قرار" (a deal with yourself) is warm and works in every place.

### T2 · Fix · Promise badges and counter

| English | Current | Proposed |
|---|---|---|
| KEPT | عمل‌شده | خوش‌قولی |
| BROKEN | شکسته | بدقولی |
| Promises kept | قول‌های عمل‌شده | خوش‌قولی |

**Why:** "عمل‌شده" and "شکسته" are literal. "عمل‌شده" also means a person who had surgery. "خوش‌قول / بدقول" is exactly this idea.

### T3 · Fix · Promise help

| English | Current | Proposed |
|---|---|---|
| Kept by deadline = mark. Missed = scar. | تا مهلت انجام شود، نشان می‌گیرد؛ نشود، ردش می‌ماند. | سر وقت انجامش بدهی، خوش‌قولی ثبت می‌شود؛ ندهی، بدقولی. |
| Mark a task as a commitment — kept or broken, on the record. | پای یک کار قول بده؛ عمل‌شده یا شکسته، ثبت می‌ماند. | برای انجام یک کار قول بده. خوش‌قول باشی یا بدقول، در کارنامه‌ات می‌ماند. |

**Why:** "نشان می‌گیرد؛ نشود، ردش می‌ماند" is hard to follow even after reading it twice.

### T4 · Fix · Overdue task, set aside

| English | Current | Proposed |
|---|---|---|
| Rest | استراحت | فعلاً بماند |
| REST UNTIL | استراحت تا | کنار بماند تا |
| That deadline passed. Rest this one — bring it back when you're ready. | مهلت این کار گذشته. بگذار استراحت کند و هر وقت آماده بودی برش گردان. | مهلت این کار گذشته. فعلاً کنارش بگذار و هر وقت آماده بودی برش گردان. |

**Why:** People rest, tasks do not. "بگذار استراحت کند" is funny by accident.

### T5 · Better · Set aside for 3 days

| English | Current | Proposed |
|---|---|---|
| Short breather | یک نفس کوتاه | یک وقفهٔ کوتاه |

**Why:** "یک نفس کوتاه" is literally one short breath, almost a medical note.

### T6 · Better · Subtasks

| English | Current | Proposed |
|---|---|---|
| Sub-tasks | زیرکارها | قدم‌ها |
| SUB-TASKS | زیرکارها | قدم‌ها |
| Step... | مرحله... | قدم... |
| Add step... | افزودن مرحله... | افزودن قدم... |
| Break things down — sub-tasks are now available. | کارها را خرد کن: زیرکارها باز شد. | از حالا می‌توانی کارهای بزرگ را به چند قدم کوچک تقسیم کنی. |

**Why:** "زیرکار" is a coined copy of "sub-task", and "کارها را خرد کن" sounds like chopping. It also frees "مرحله" for challenge milestones.

### T7 · Better · Neglected task

| English | Current | Proposed |
|---|---|---|
| Planted {daysAgo} days ago. | {daysAgo} روز پیش کاشته شد. | این را {daysAgo} روز پیش کاشتی. |

**Why:** "کاشته شد" is an impersonal passive. With "کاشتی" the seedling joke lands.

### T8 · Better · Neglected project

| English | Current | Proposed |
|---|---|---|
| Dormant {daysDormant}d — take action or dissolve | {daysDormant} روز راکد مانده: شروعش کن یا ببندش | {daysDormant} روز است تکان نخورده: شروعش کن یا جمعش کن |
| Dormant {daysDormant}d · take action or dissolve | {daysDormant} روز راکد، شروعش کن یا ببندش | {daysDormant} روز است تکان نخورده، شروعش کن یا جمعش کن |

**Why:** "راکد" is for water or the economy. "ببندش" (close it) is vague.

### T9 · Better · Priority scale

| English | Current | Proposed |
|---|---|---|
| Low | کم | کم‌اهمیت |
| low | کم | کم‌اهمیت |
| medium | متوسط | معمولی |

**Why:** The three levels are now "کم / معمولی / مهم" in one place and "کم / متوسط / مهم" in another. "کم" does not pair with "مهم".

### T10 · Better · Clear finished tasks

| English | Current | Proposed |
|---|---|---|
| SWEEP {sweepCount} | جمع کردن {sweepCount} | جمع کردن {sweepCount} کار |

**Why:** "جمع کردن ۳" reads like arithmetic: add 3.

### T11 · Better · After a deep work session

| English | Current | Proposed |
|---|---|---|
| Anything worth remembering? | چیزی هست که یادت بماند؟ | نکته‌ای هست که بخواهی یادت بماند؟ |

**Why:** "چیزی هست که یادت بماند؟" sounds like doubting your memory.

### T12 · Fix · Habit note

| English | Current | Proposed |
|---|---|---|
| Completion Note | یادداشت انجام | یادداشت این روز |
| Completion Notes | یادداشت انجام | یادداشت روزانهٔ عادت |

**Why:** "یادداشت انجام" is two nouns stuck together and does not mean anything.

### T13 · Fix · Habit page, linked challenges

| English | Current | Proposed |
|---|---|---|
| Powers | پیش‌برندهٔ | چالش‌هایی که جلو می‌برد |

**Why:** "پیش‌برندهٔ" is a heading that stops mid-phrase, like writing "Driver of".

### T14 · Better · Habit form

| English | Current | Proposed |
|---|---|---|
| Time Block | وقتِ روز | بخش روز |

**Why:** "وقتِ روز" is not a phrase in Persian.

### T15 · Better · Strength score

| English | Current | Proposed |
|---|---|---|
| Strength Score | امتیاز قدرت | امتیاز پایداری |
| Strength | قدرت | پایداری |
| Habit strength | قدرت عادت | پایداری عادت‌ها |

**Why:** "قدرت" sounds like a game character. The score measures consistency, and "قدرت عادت" is a book title.

**Note:** If you take this one, the other lines that say "قدرت" change with it.


## X. System and settings

### X1 · Fix · Backup error

| English | Current | Proposed |
|---|---|---|
| Missing or invalid "version" field (got {value}). Is this a Day Progress backup? | نسخهٔ فایل مشخص نیست ({value}). مطمئنی پشتیبانِ «پیشرفت روز» است؟ | نسخهٔ فایل مشخص نیست ({value}). مطمئنی پشتیبانِ همین برنامه است؟ |

**Why:** The old app name was translated as "پیشرفت روز". The app is called Dawn, so the user is asked about a program they never heard of.

### X2 · Fix · First screen

| English | Current | Proposed |
|---|---|---|
| It starts simple on purpose. New tools surface as you use what's already here — nothing to dig for, nothing to set up. | … نه چیزی را باید بگردی، نه تنظیم کنی. | … لازم نیست دنبال چیزی بگردی یا چیزی را تنظیم کنی. |

**Why:** Grammar mistake: it is "دنبال چیزی گشتن", not "چیزی را گشتن".

### X3 · Better · Archive and trash sheet

| English | Current | Proposed |
|---|---|---|
| Storage. | انبار. | گنجه. |
| {taskCount} task inside will be moved to trash. Recoverable from the storage until you empty it. | … از انبار برمی‌گردد | … از گنجه برمی‌گردد |
| {taskCount} tasks inside will be moved to trash. Recoverable from the storage until you empty it. | … از انبار برمی‌گردد | … از گنجه برمی‌گردد |

**Why:** "انبار" is a warehouse. "گنجه" is the cupboard at home where you put things away. A plainer choice is "کنارگذاشته‌ها".

### X4 · Better · Sharing

| English | Current | Proposed |
|---|---|---|
| Share Note | هم‌رسانی یادداشت | فرستادن یادداشت |
| Sharing is not available on this device. | هم‌رسانی روی این گوشی ممکن نیست. | فرستادن فایل روی این گوشی ممکن نیست. |

**Why:** "هم‌رسانی" is a language-academy word that people do not use.

### X5 · Better · Word count

| English | Current | Proposed |
|---|---|---|
| {rnWords} words | {rnWords} واژه | {rnWords} کلمه |
| {count}w | {count} واژه | {count} کلمه |
| 500 Words Daily | روزی ۵۰۰ واژه | روزی ۵۰۰ کلمه |
| Write 500 words. No editing. | ۵۰۰ واژه بنویس. بدون ویرایش. | ۵۰۰ کلمه بنویس. بدون ویرایش. |
| Five hundred words a day for thirty-one days. Anything — fiction, journal, drafts. The rule is no editing … | … روزی پانصد واژه | … روزی پانصد کلمه |

**Why:** "واژه" is literary. For counting, everyone says "کلمه".

### X6 · Taste · Confirm button

| English | Current | Proposed |
|---|---|---|
| OK | باشه | فهمیدم |

**Why:** "باشه" is the only spoken-style word in an app written in formal-simple Persian. "فهمیدم" is already used for "GOT IT".

### X7 · Taste · Retired habits

| English | Current | Proposed |
|---|---|---|
| Retire this habit? | این عادت بازنشسته شود؟ | این عادت را کنار می‌گذاری؟ |
| Retire Habit | بازنشسته کردن عادت | کنار گذاشتن عادت |
| Retire | بازنشسته کن | کنار بگذار |
| Retired · {count} | بازنشسته ({count}) | کنارگذاشته ({count}) |

**Why:** "بازنشسته" for a habit is a direct copy of "retire". It can be charming, so this is your call.

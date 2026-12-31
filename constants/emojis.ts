/** Emojis of the picker in Chat, each followed by the words it can be found with. */

const groups = {
  'Smileys': `😀 grin happy, 😃 smile happy, 😄 smile happy, 😁 grin teeth, 😆 laugh, 😅 sweat laugh relief, 🤣 rofl laugh lol, 😂 laugh joy tears lol, 🙂 smile, 🙃 upside down,
    😉 wink, 😊 blush smile, 😇 angel innocent, 🥰 love hearts, 😍 love heart eyes, 🤩 star wow excited, 😘 kiss love, 😗 kiss, 😚 kiss, 😋 yummy tasty food,
    😛 tongue, 😜 tongue wink crazy, 🤪 crazy silly, 😝 tongue, 🤑 money rich, 🤗 hug, 🤭 oops giggle, 🤫 quiet shh secret, 🤔 think hmm, 🤐 zip secret,
    🤨 doubt eyebrow, 😐 neutral, 😑 blank, 😶 silent, 😏 smirk, 😒 bored annoyed, 🙄 eye roll, 😬 awkward grimace, 😌 calm relief, 😔 sad,
    😪 sleepy tired, 🤤 drool, 😴 sleep, 😷 mask sick, 🤒 sick fever, 🤕 hurt injured, 🤢 sick, 🤮 vomit sick, 🤧 sneeze cold, 🥵 hot,
    🥶 cold freezing, 🥴 dizzy, 😵 dizzy, 🤯 mind blown shocked, 🥳 party celebrate birthday, 😎 cool sunglasses, 🤓 nerd study, 🧐 inspect, 😕 confused, 😟 worried,
    🙁 sad, 😮 wow surprised, 😲 shocked wow, 😳 embarrassed, 🥺 please puppy, 😦 worried, 😨 scared fear, 😰 anxious sweat, 😥 sad relief, 😢 cry sad,
    😭 cry sob sad, 😱 scream scared, 😖 upset, 😣 struggle, 😞 disappointed sad, 😓 sweat work, 😩 tired, 😫 tired, 🥱 yawn bored, 😤 proud angry,
    😡 angry mad, 😠 angry, 🤬 swear angry, 😈 devil, 💀 skull dead, 💩 poop, 🤡 clown, 👻 ghost, 👽 alien, 🤖 robot,
    😺 cat, 😹 cat laugh, 😻 cat love, 🙈 monkey see no evil, 🙉 monkey hear no evil, 🙊 monkey speak no evil`,
  'People': `👋 hello hi bye wave, 🤚 hand, 🖐️ hand five, ✋ stop hand, 👌 ok perfect, 🤏 small little, ✌️ peace victory, 🤞 luck hope fingers, 🤟 love, 🤘 rock,
    🤙 call, 👈 left, 👉 right, 👆 up, 👇 down, ☝️ one point, 👍 thumbs up yes good like ok, 👎 thumbs down no bad dislike, ✊ fist, 👊 punch,
    👏 clap well done, 🙌 hooray hands, 👐 hands, 🤲 hands pray, 🤝 handshake deal agree, 🙏 please thanks pray namaste, ✍️ write, 💅 nails, 🤳 selfie, 💪 strong muscle,
    👀 eyes look, 👁️ eye, 👅 tongue, 👄 lips, 🧠 brain smart, 👶 baby, 👦 boy, 👧 girl, 👨 man, 👩 woman,
    👴 old man, 👵 old woman, 🙅 no, 🙆 ok, 🙋 hand question, 🙇 bow sorry thanks, 🤦 facepalm, 🤷 shrug dunno, 👮 police, 👷 worker,
    👸 princess, 🤴 prince, 🎅 santa christmas, 🦸 hero, 🧑‍💻 developer computer work, 🧑‍🎓 student graduate, 🧑‍🏫 teacher, 🧑‍⚕️ doctor, 🚶 walk, 🏃 run,
    💃 dance, 🕺 dance, 👫 couple, 👪 family, 👥 people group, 🗣️ speak`,
  'Nature': `🐶 dog, 🐱 cat, 🐭 mouse, 🐰 rabbit, 🦊 fox, 🐻 bear, 🐼 panda, 🐨 koala, 🐯 tiger, 🦁 lion,
    🐮 cow, 🐷 pig, 🐸 frog, 🐵 monkey, 🐔 chicken, 🐧 penguin, 🐦 bird, 🐤 chick, 🦆 duck, 🦉 owl,
    🐺 wolf, 🐴 horse, 🦄 unicorn, 🐝 bee, 🦋 butterfly, 🐌 snail slow, 🐞 ladybug bug, 🐢 turtle slow, 🐍 snake, 🐙 octopus,
    🐬 dolphin, 🐳 whale, 🐟 fish, 🐘 elephant, 🐪 camel, 🦚 peacock, 🐾 paw, 🌵 cactus, 🎄 christmas tree, 🌲 tree,
    🌴 palm tree, 🌱 plant, 🍀 luck clover, 🍁 leaf autumn, 🌹 rose flower, 🌺 flower, 🌸 flower blossom, 🌻 sunflower, 🌷 tulip flower, 💐 flowers bouquet,
    🌍 earth world, 🌙 moon night, ⭐ star, 🌟 star shine, ✨ sparkles shine, ⚡ lightning fast, 🔥 fire hot lit, 🌈 rainbow, ☀️ sun sunny, ⛅ cloud sun,
    ☁️ cloud, 🌧️ rain, ⛈️ storm, ❄️ snow cold, ☃️ snowman, 💧 water drop, 🌊 wave sea`,
  'Food': `🍎 apple, 🍊 orange, 🍋 lemon, 🍌 banana, 🍉 watermelon, 🍇 grapes, 🍓 strawberry, 🍒 cherry, 🍑 peach, 🥭 mango,
    🍍 pineapple, 🥥 coconut, 🍅 tomato, 🥑 avocado, 🥔 potato, 🥕 carrot, 🌽 corn, 🌶️ chilli spicy, 🧅 onion, 🍞 bread,
    🥐 croissant, 🧀 cheese, 🥚 egg, 🍳 breakfast egg, 🥞 pancakes, 🍗 chicken, 🍔 burger, 🍟 fries, 🍕 pizza, 🌭 hot dog,
    🥪 sandwich, 🌮 taco, 🥗 salad, 🍝 pasta, 🍜 noodles, 🍲 stew, 🍛 curry rice, 🍣 sushi, 🍚 rice, 🍦 ice cream,
    🍩 donut, 🍪 cookie, 🎂 birthday cake, 🍰 cake, 🍫 chocolate, 🍬 candy sweet, 🍿 popcorn movie, 🥛 milk, ☕ coffee tea, 🍵 tea,
    🥤 drink, 🧃 juice, 🍺 beer, 🍻 cheers beer, 🥂 cheers, 🍷 wine, 🍽️ dinner lunch food`,
  'Activities': `⚽ football soccer, 🏀 basketball, 🏈 american football, 🏏 cricket, 🎾 tennis, 🏐 volleyball, 🏓 table tennis, 🏸 badminton, 🥊 boxing, 🏆 trophy win,
    🥇 gold first medal, 🥈 silver second medal, 🥉 bronze third medal, 🎯 target goal, 🎮 game, 🎲 dice, ♟️ chess, 🎨 art paint, 🎬 movie, 🎤 sing mic,
    🎧 headphones music, 🎵 music, 🎶 music, 🎸 guitar, 🎹 piano, 🥁 drum, 🎉 party celebrate congratulations, 🎊 party celebrate, 🎈 balloon birthday, 🎁 gift present,
    🪔 diwali lamp, 🎆 fireworks, 🚗 car, 🚕 taxi, 🚌 bus, 🚲 bicycle, 🏍️ motorbike, 🚆 train, ✈️ plane travel flight, 🚀 rocket launch,
    🚁 helicopter, 🚢 ship, 🚦 traffic, 🏠 home house, 🏢 office, 🏥 hospital, 🏫 school, 🏖️ beach holiday, ⛰️ mountain, 🗺️ map`,
  'Objects': `💻 laptop computer, 🖥️ computer, ⌨️ keyboard, 🖨️ printer, 📱 phone mobile, ☎️ telephone, 🔋 battery, 🔌 plug, 📷 camera photo, 🎥 video camera,
    📺 tv, ⏰ alarm clock, ⌚ watch, ⏳ time wait, 💡 idea light, 🔦 torch, 💰 money, 💵 cash money, 💳 card pay, 🧾 receipt bill,
    ✉️ mail letter, 📧 email, 📦 package box, 📝 note write, 📄 document, 📁 folder, 📅 calendar date, 📊 chart, 📈 growth up, 📉 down,
    📌 pin, 📎 paperclip attach, ✂️ scissors, 📚 books study, 📖 book read, ✏️ pencil, 🖊️ pen, 🔍 search, 🔒 lock, 🔑 key,
    🔨 hammer, 🔧 wrench fix, ⚙️ settings gear, 🧪 test, 💊 medicine, 🛒 shopping cart, 🛏️ bed, 🚿 shower, 👕 shirt, 👖 jeans,
    👟 shoes, 👑 crown king, 💍 ring, 💎 diamond, 👓 glasses, ☂️ umbrella, 🎒 bag`,
  'Symbols': `❤️ love red heart, 🧡 orange heart, 💛 yellow heart, 💚 green heart, 💙 blue heart, 💜 purple heart, 🖤 black heart, 🤍 white heart, 🤎 brown heart, 💔 broken heart sad,
    💕 love hearts, 💖 love heart, 💗 love heart, 💘 love arrow, 💯 hundred perfect, ✅ yes done check, ☑️ check, ✔️ check yes, ❌ no wrong cross, ⭕ circle,
    🚫 not allowed no, ⛔ stop, ❗ important, ❓ question, ‼️ important, ⚠️ warning, 🔴 red, 🟠 orange, 🟡 yellow, 🟢 green,
    🔵 blue, 🟣 purple, ⚫ black, ⚪ white, 🔔 bell, 🔕 mute, 💬 chat message, 💭 thought, 💤 sleep, 💥 boom,
    💦 water sweat, ➕ plus add, ➖ minus, ➡️ right arrow, ⬅️ left arrow, ⬆️ up arrow, ⬇️ down arrow, 🔄 refresh reload, 🔗 link, ♻️ recycle,
    🆗 ok, 🆕 new, 🆒 cool, 🆘 help, 🕉️ om, ☪️ islam, ✝️ cross, 🏁 finish, 🚩 flag, 🏳️‍🌈 rainbow flag, 🇮🇳 india flag`,
};

export const quickReactions = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export interface Emoji { symbol: string; words: string }
export interface EmojiGroup { name: string; emojis: Emoji[] }

export const emojiGroups: EmojiGroup[] = Object.entries(groups).map(([name, list]) => ({
  name,
  emojis: list.split(',').map((entry) => {
    const [symbol, ...words] = entry.trim().split(' ');
    return { symbol, words: words.join(' ') };
  }),
}));

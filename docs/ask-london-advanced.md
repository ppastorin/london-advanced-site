# Ask London Advanced on iPhone

Open **Search** on London Advanced. Type your question or tap the microphone on the iPhone keyboard, then tap **Search**. Try “Charity shops near me”, “Markets in west London next Sunday” or “Find the Parkland Walk itinerary”.

## Share one Siri shortcut

The site handles the questions. Build the shortcut once on an iPhone and share its iCloud link with everyone who wants to start from Siri.

1. In Apple Shortcuts, create a shortcut named **Ask London Advanced**.
2. Add **Dictate Text**. Keep **Stop Listening** set to **After Pause** and choose the language you plan to test.
3. Add **URL Encode**. Set its input to the **Dictated Text** variable.
4. Add **URL**. Enter `https://www.londonadvanced.com/search/#ask=` and insert the output of **URL Encode** immediately after the equals sign. For the Italian version use `https://www.londonadvanced.com/it/cerca/#ask=`. Either page recognises English and Italian tool phrases.
5. Add **Open URLs** with the URL from the previous step.
6. On an unlocked iPhone, say “Hey Siri, Ask London Advanced”, then “Which markets are on in west London next Sunday?” Check that the suggested card shows the intended date and opens the filtered calendar. Try “Charity shops near me” and check both the permission and the place-search fallback.
7. In the shortcut editor, tap **Share → Copy iCloud Link**. Open the copied link on another iPhone to verify that it offers **Add Shortcut**.

Share this text with the link: “Tap **Add Shortcut**. Say **Hey Siri, Ask London Advanced**, wait for the listening prompt, then say your question.”

[Apple’s shortcut sharing instructions](https://support.apple.com/en-gb/guide/shortcuts/apdf01f8c054/ios)

## Website handoff

The shortcut sends a URL-encoded question in the `#ask=` fragment. Search reads and removes the fragment in the browser. Extend `search/ask.mjs` to add tool routing without changing the shortcut. The Markets Calendar uses the same date for From and To for single-day requests. “Next Sunday” means Sunday in the following Monday-to-Sunday week, and the suggested card displays the date before opening the calendar.

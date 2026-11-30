// Every sentence Board Bolo speaks, in each prototype language.
// Shared by the browser (window.BB_I18N) and the server (require).
// Keep sentences short: under 10 words where possible.
(function (root) {
  // Order = order on the language page.
  const LANGS = {
    hi: { name: 'हिन्दी', english: 'Hindi', tts: 'hi-IN' },
    ml: { name: 'മലയാളം', english: 'Malayalam', tts: 'ml-IN' },
    ta: { name: 'தமிழ்', english: 'Tamil', tts: 'ta-IN' },
    te: { name: 'తెలుగు', english: 'Telugu', tts: 'te-IN' },
    kn: { name: 'ಕನ್ನಡ', english: 'Kannada', tts: 'kn-IN' },
    bn: { name: 'বাংলা', english: 'Bengali', tts: 'bn-IN' },
    en: { name: 'English', english: 'English', tts: 'en-IN' },
  };

  const M = {
    welcome: {
      hi: 'नमस्ते! अपनी भाषा में बोलिए।',
      ml: 'നമസ്കാരം! നിങ്ങളുടെ ഭാഷയിൽ സംസാരിക്കൂ.',
      en: 'Hello! Please speak in your language.',
      bn: 'নমস্কার! আপনার ভাষায় বলুন।',
      ta: 'வணக்கம்! உங்கள் மொழியில் பேசுங்கள்.',
    },
    lang_chosen: {
      hi: 'ठीक है। बोर्ड की तरफ़ कैमरा कीजिए और बटन दबाइए।',
      ml: 'ശരി. ബോർഡിലേക്ക് ക്യാമറ കാണിച്ച് ബട്ടൺ അമർത്തൂ.',
      en: 'Okay. Point the camera at the board and press the button.',
      bn: 'ঠিক আছে। বোর্ডের দিকে ক্যামেরা ধরে বোতাম টিপুন।',
      ta: 'சரி. போர்டை நோக்கி கேமராவை காட்டி பட்டனை அழுத்துங்கள்.',
    },
    board_says: {
      hi: 'बोर्ड पर लिखा है: {text}।',
      ml: 'ബോർഡിൽ എഴുതിയിരിക്കുന്നത്: {text}.',
      en: 'The board says: {text}.',
      bn: 'বোর্ডে লেখা আছে: {text}।',
      ta: 'போர்டில் எழுதியிருப்பது: {text}.',
    },
    ui_point: {
      hi: 'बोर्ड की तरफ़ कैमरा कीजिए', ml: 'ബോർഡിലേക്ക് ക്യാമറ കാണിക്കൂ', en: 'Point at the bus board',
      bn: 'বোর্ডের দিকে ক্যামেরা ধরুন', ta: 'போர்டை நோக்கி காட்டுங்கள்',
    },
    ui_board: {
      hi: 'बोर्ड पर लिखा है', ml: 'ബോർഡിൽ എഴുതിയത്', en: 'The board says', bn: 'বোর্ডে লেখা', ta: 'போர்டில் உள்ளது',
    },
    ui_where: {
      hi: 'कहाँ जाना है?', ml: 'എവിടെ പോകണം?', en: 'Where to?', bn: 'কোথায় যাবেন?', ta: 'எங்கே போக?',
    },
    ui_reading: {
      hi: 'पढ़ रहे हैं…', ml: 'വായിക്കുന്നു…', en: 'Reading…', bn: 'পড়ছি…', ta: 'படிக்கிறேன்…',
    },
    ui_listening: {
      hi: 'सुन रहे हैं… फिर से दबाइए', ml: 'കേൾക്കുന്നു… വീണ്ടും അമർത്തൂ', en: 'Listening… tap again to stop',
      bn: 'শুনছি… আবার টিপুন', ta: 'கேட்கிறேன்… மீண்டும் அழுத்துங்கள்',
    },
    confirm_lang: {
      hi: 'हिन्दी? हाँ या नहीं?',
      ml: 'മലയാളം? അതെ അല്ലെങ്കിൽ ഇല്ല?',
      en: 'English? Yes or no?',
      bn: 'বাংলা? হ্যাঁ না না?',
      ta: 'தமிழ்? ஆம் அல்லது இல்லை?',
    },
    ask_dest: {
      hi: 'आपको कहाँ जाना है?',
      ml: 'നിങ്ങൾക്ക് എവിടെ പോകണം?',
      en: 'Where do you want to go?',
      bn: 'আপনি কোথায় যেতে চান?',
      ta: 'நீங்கள் எங்கே போக வேண்டும்?',
    },
    dest_saved: {
      hi: 'ठीक है, {dest}। अब बस के बोर्ड की फ़ोटो लीजिए।',
      ml: 'ശരി, {dest}. ഇനി ബസ് ബോർഡിന്റെ ഫോട്ടോ എടുക്കൂ.',
      en: 'Okay, {dest}. Now take a photo of the bus board.',
      bn: 'ঠিক আছে, {dest}। এবার বাসের বোর্ডের ছবি তুলুন।',
      ta: 'சரி, {dest}. இப்போது பஸ் போர்டை படம் எடுங்கள்.',
    },
    say_again: {
      hi: 'माफ़ कीजिए, फिर से बोलिए।',
      ml: 'ക്ഷമിക്കണം, ഒന്നുകൂടി പറയൂ.',
      en: 'Sorry, please say that again.',
      bn: 'দুঃখিত, আবার বলুন।',
      ta: 'மன்னிக்கவும், மீண்டும் சொல்லுங்கள்.',
    },
    pick_place: {
      hi: 'नीचे से अपनी जगह छूइए।',
      ml: 'താഴെ നിന്ന് സ്ഥലം തൊടൂ.',
      en: 'Touch your place below.',
      bn: 'নিচ থেকে জায়গাটা ছুঁয়ে দিন।',
      ta: 'கீழே உங்கள் இடத்தைத் தொடுங்கள்.',
    },
    need_dest: {
      hi: 'पहले बताइए, आपको कहाँ जाना है?',
      ml: 'ആദ്യം പറയൂ, എവിടെ പോകണം?',
      en: 'First tell me, where do you want to go?',
      bn: 'আগে বলুন, কোথায় যেতে চান?',
      ta: 'முதலில் சொல்லுங்கள், எங்கே போக வேண்டும்?',
    },
    yes: {
      hi: 'हाँ, यह बस {dest} जाती है। आप चढ़ सकते हैं।',
      ml: 'അതെ, ഈ ബസ് {dest} പോകും. കയറാം.',
      en: 'Yes, this bus goes to {dest}. You can get in.',
      bn: 'হ্যাঁ, এই বাস {dest} যায়। আপনি উঠতে পারেন।',
      ta: 'ஆம், இந்த பஸ் {dest} போகும். ஏறலாம்.',
    },
    no: {
      hi: 'नहीं, यह बस {dest} नहीं जाती। यह {board} जाती है।',
      ml: 'ഇല്ല, ഈ ബസ് {dest} പോകില്ല. ഇത് {board} പോകും.',
      en: 'No, this bus does not go to {dest}. It goes to {board}.',
      bn: 'না, এই বাস {dest} যায় না। এটা {board} যায়।',
      ta: 'இல்லை, இந்த பஸ் {dest} போகாது. இது {board} போகும்.',
    },
    notsure_retake: {
      hi: 'मुझे पक्का नहीं पता। बोर्ड साफ़ नहीं दिख रहा। थोड़ा पास जाइए।',
      ml: 'ഉറപ്പില്ല. ബോർഡ് വ്യക്തമല്ല. കുറച്ചുകൂടി അടുത്ത് പോകൂ.',
      en: 'I am not sure. The board is not clear. Please move closer.',
      bn: 'আমি নিশ্চিত নই। বোর্ড পরিষ্কার না। একটু কাছে যান।',
      ta: 'உறுதியாக தெரியவில்லை. போர்டு தெளிவாக இல்லை. அருகில் செல்லுங்கள்.',
    },
    notsure_medium: {
      hi: 'शायद बोर्ड पर {board} लिखा है। पक्का नहीं। एक और फ़ोटो लीजिए।',
      ml: 'ബോർഡിൽ {board} എന്നാകാം. ഉറപ്പില്ല. ഒരു ഫോട്ടോ കൂടി എടുക്കൂ.',
      en: 'The board may say {board}. Not sure. Please take another photo.',
      bn: 'বোর্ডে হয়তো {board} লেখা। নিশ্চিত নই। আরেকটা ছবি তুলুন।',
      ta: 'போர்டில் {board} இருக்கலாம். உறுதியில்லை. இன்னொரு படம் எடுங்கள்.',
    },
    notsure_via: {
      hi: 'यह बस {board} जाती है। शायद {dest} होकर जाए, पर पक्का नहीं। कंडक्टर से पूछ लीजिए।',
      ml: 'ഈ ബസ് {board} പോകും. {dest} വഴി ആകാം, ഉറപ്പില്ല. കണ്ടക്ടറോട് ചോദിക്കൂ.',
      en: 'This bus goes to {board}. It may pass {dest}, but I am not sure. Please ask the conductor.',
      bn: 'এই বাস {board} যায়। হয়তো {dest} হয়ে যায়, নিশ্চিত নই। কন্ডাক্টরকে জিজ্ঞেস করুন।',
      ta: 'இந்த பஸ் {board} போகும். {dest} வழியாக போகலாம், உறுதியில்லை. கண்டக்டரிடம் கேளுங்கள்.',
    },
    notsure_unknown: {
      hi: 'बोर्ड की जगह मुझे समझ नहीं आई। कंडक्टर से पूछ लीजिए।',
      ml: 'ബോർഡിലെ സ്ഥലം മനസ്സിലായില്ല. കണ്ടക്ടറോട് ചോദിക്കൂ.',
      en: 'I could not understand the place on the board. Please ask the conductor.',
      bn: 'বোর্ডের জায়গাটা বুঝতে পারিনি। কন্ডাক্টরকে জিজ্ঞেস করুন।',
      ta: 'போர்டில் உள்ள இடம் புரியவில்லை. கண்டக்டரிடம் கேளுங்கள்.',
    },
    mybus_on: {
      hi: 'ठीक है। हर बस की तरफ़ फ़ोन कीजिए। मैं बताऊँगी।',
      ml: 'ശരി. ഓരോ ബസിലേക്കും ഫോൺ കാണിക്കൂ. ഞാൻ പറയാം.',
      en: 'Okay. Point the phone at each bus. I will tell you.',
      bn: 'ঠিক আছে। প্রতিটা বাসের দিকে ফোন ধরুন। আমি বলব।',
      ta: 'சரி. ஒவ்வொரு பஸ்ஸையும் நோக்கி போனை காட்டுங்கள். நான் சொல்கிறேன்.',
    },
    mybus_off: {
      hi: 'मेरी बस मोड बंद।',
      ml: 'എന്റെ ബസ് മോഡ് നിർത്തി.',
      en: 'My Bus mode is off.',
      bn: 'আমার বাস মোড বন্ধ।',
      ta: 'என் பஸ் முறை நிறுத்தப்பட்டது.',
    },
    mybus_not: {
      hi: 'यह आपकी बस नहीं है।',
      ml: 'ഇത് നിങ്ങളുടെ ബസ് അല്ല.',
      en: 'This is not your bus.',
      bn: 'এটা আপনার বাস না।',
      ta: 'இது உங்கள் பஸ் இல்லை.',
    },
    mybus_yes: {
      hi: 'यह आपकी बस है! {dest}। चढ़ जाइए।',
      ml: 'ഇതാണ് നിങ്ങളുടെ ബസ്! {dest}. കയറൂ.',
      en: 'This is your bus! {dest}. Get in.',
      bn: 'এটাই আপনার বাস! {dest}। উঠে পড়ুন।',
      ta: 'இதுதான் உங்கள் பஸ்! {dest}. ஏறுங்கள்.',
    },
    conductor_show: {
      hi: 'फ़ोन कंडक्टर को दिखाइए। बीप के बाद वे बोलें।',
      ml: 'ഫോൺ കണ്ടക്ടറെ കാണിക്കൂ. ബീപ്പിന് ശേഷം അവർ പറയട്ടെ.',
      en: 'Show the phone to the conductor. They speak after the beep.',
      bn: 'ফোনটা কন্ডাক্টরকে দেখান। বিপের পরে উনি বলবেন।',
      ta: 'போனை கண்டக்டரிடம் காட்டுங்கள். பீப்புக்குப் பிறகு அவர் பேசட்டும்.',
    },
    conductor_said: {
      hi: 'कंडक्टर ने कहा: {text}',
      ml: 'കണ്ടക്ടർ പറഞ്ഞു: {text}',
      en: 'The conductor said: {text}',
      bn: 'কন্ডাক্টর বললেন: {text}',
      ta: 'கண்டக்டர் சொன்னார்: {text}',
    },
    key_not_set: {
      hi: 'की सेट नहीं है। डेमो मोड चल रहा है।',
      ml: 'കീ സെറ്റ് ചെയ്തിട്ടില്ല. ഡെമോ മോഡ്.',
      en: 'Key not set. Running in demo mode.',
      bn: 'কী সেট করা নেই। ডেমো মোড চলছে।',
      ta: 'கீ அமைக்கப்படவில்லை. டெமோ முறை.',
    },
    network: {
      hi: 'इंटरनेट या सर्विस नहीं चल रही। फिर कोशिश कीजिए।',
      ml: 'ഇന്റർനെറ്റ് ഇല്ല. വീണ്ടും ശ്രമിക്കൂ.',
      en: 'Internet or service is not working. Please try again.',
      bn: 'ইন্টারনেট বা সার্ভিস চলছে না। আবার চেষ্টা করুন।',
      ta: 'இணையம் வேலை செய்யவில்லை. மீண்டும் முயற்சிக்கவும்.',
    },
    no_camera: {
      hi: 'कैमरा नहीं खुला। नमूना बोर्ड चुनिए।',
      ml: 'ക്യാമറ തുറന്നില്ല. സാമ്പിൾ ബോർഡ് തിരഞ്ഞെടുക്കൂ.',
      en: 'Camera did not open. Pick a sample board.',
      bn: 'ক্যামেরা খোলেনি। নমুনা বোর্ড বেছে নিন।',
      ta: 'கேமரா திறக்கவில்லை. மாதிரி போர்டை தேர்ந்தெடுங்கள்.',
    },
  };

  // Telugu and Kannada, kept together so each language is easy to review.
  const MORE = {
    te: {
      welcome: 'నమస్కారం! మీ భాషలో మాట్లాడండి.',
      lang_chosen: 'సరే. బోర్డు వైపు కెమెరా చూపించి బటన్ నొక్కండి.',
      board_says: 'బోర్డు మీద రాసి ఉంది: {text}.',
      ui_point: 'బోర్డు వైపు కెమెరా చూపండి',
      ui_board: 'బోర్డు మీద ఉన్నది',
      ui_where: 'ఎక్కడికి వెళ్ళాలి?',
      ui_reading: 'చదువుతున్నాను…',
      ui_listening: 'వింటున్నాను… మళ్ళీ నొక్కండి',
      confirm_lang: 'తెలుగు? అవును లేదా కాదు?',
      ask_dest: 'మీరు ఎక్కడికి వెళ్ళాలి?',
      dest_saved: 'సరే, {dest}. ఇప్పుడు బస్సు బోర్డు ఫోటో తీయండి.',
      say_again: 'క్షమించండి, మళ్ళీ చెప్పండి.',
      pick_place: 'కింద మీ ప్రదేశాన్ని తాకండి.',
      need_dest: 'ముందు చెప్పండి, ఎక్కడికి వెళ్ళాలి?',
      yes: 'అవును, ఈ బస్సు {dest} వెళ్తుంది. ఎక్కవచ్చు.',
      no: 'లేదు, ఈ బస్సు {dest} వెళ్ళదు. ఇది {board} వెళ్తుంది.',
      notsure_retake: 'ఖచ్చితంగా తెలియదు. బోర్డు స్పష్టంగా లేదు. కొంచెం దగ్గరగా వెళ్ళండి.',
      notsure_medium: 'బోర్డు మీద {board} ఉండవచ్చు. ఖచ్చితం కాదు. ఇంకో ఫోటో తీయండి.',
      notsure_via: 'ఈ బస్సు {board} వెళ్తుంది. {dest} మీదుగా వెళ్ళవచ్చు, ఖచ్చితం కాదు. కండక్టర్‌ని అడగండి.',
      notsure_unknown: 'బోర్డు మీద ప్రదేశం అర్థం కాలేదు. కండక్టర్‌ని అడగండి.',
      mybus_on: 'సరే. ప్రతి బస్సు వైపు ఫోన్ చూపండి. నేను చెప్తాను.',
      mybus_off: 'నా బస్సు మోడ్ ఆపివేయబడింది.',
      mybus_not: 'ఇది మీ బస్సు కాదు.',
      mybus_yes: 'ఇదే మీ బస్సు! {dest}. ఎక్కండి.',
      conductor_show: 'ఫోన్ కండక్టర్‌కి చూపండి. బీప్ తర్వాత వారు మాట్లాడతారు.',
      conductor_said: 'కండక్టర్ చెప్పారు: {text}',
      key_not_set: 'కీ సెట్ కాలేదు. డెమో మోడ్ నడుస్తోంది.',
      network: 'ఇంటర్నెట్ లేదా సర్వీస్ పని చేయడం లేదు. మళ్ళీ ప్రయత్నించండి.',
      no_camera: 'కెమెరా తెరుచుకోలేదు. నమూనా బోర్డు ఎంచుకోండి.',
    },
    kn: {
      welcome: 'ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ.',
      lang_chosen: 'ಸರಿ. ಬೋರ್ಡ್ ಕಡೆಗೆ ಕ್ಯಾಮೆರಾ ತೋರಿಸಿ ಬಟನ್ ಒತ್ತಿ.',
      board_says: 'ಬೋರ್ಡ್ ಮೇಲೆ ಬರೆದಿರುವುದು: {text}.',
      ui_point: 'ಬೋರ್ಡ್ ಕಡೆಗೆ ಕ್ಯಾಮೆರಾ ತೋರಿಸಿ',
      ui_board: 'ಬೋರ್ಡ್ ಮೇಲೆ ಇರುವುದು',
      ui_where: 'ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?',
      ui_reading: 'ಓದುತ್ತಿದ್ದೇನೆ…',
      ui_listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ… ಮತ್ತೆ ಒತ್ತಿ',
      confirm_lang: 'ಕನ್ನಡ? ಹೌದು ಅಥವಾ ಇಲ್ಲ?',
      ask_dest: 'ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?',
      dest_saved: 'ಸರಿ, {dest}. ಈಗ ಬಸ್ ಬೋರ್ಡ್‌ನ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
      say_again: 'ಕ್ಷಮಿಸಿ, ಮತ್ತೆ ಹೇಳಿ.',
      pick_place: 'ಕೆಳಗೆ ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಮುಟ್ಟಿ.',
      need_dest: 'ಮೊದಲು ಹೇಳಿ, ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು?',
      yes: 'ಹೌದು, ಈ ಬಸ್ {dest} ಹೋಗುತ್ತದೆ. ಹತ್ತಬಹುದು.',
      no: 'ಇಲ್ಲ, ಈ ಬಸ್ {dest} ಹೋಗುವುದಿಲ್ಲ. ಇದು {board} ಹೋಗುತ್ತದೆ.',
      notsure_retake: 'ಖಚಿತವಾಗಿ ಗೊತ್ತಿಲ್ಲ. ಬೋರ್ಡ್ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ. ಸ್ವಲ್ಪ ಹತ್ತಿರ ಹೋಗಿ.',
      notsure_medium: 'ಬೋರ್ಡ್ ಮೇಲೆ {board} ಇರಬಹುದು. ಖಚಿತವಿಲ್ಲ. ಇನ್ನೊಂದು ಫೋಟೋ ತೆಗೆಯಿರಿ.',
      notsure_via: 'ಈ ಬಸ್ {board} ಹೋಗುತ್ತದೆ. {dest} ಮೂಲಕ ಹೋಗಬಹುದು, ಖಚಿತವಿಲ್ಲ. ಕಂಡಕ್ಟರ್ ಅನ್ನು ಕೇಳಿ.',
      notsure_unknown: 'ಬೋರ್ಡ್ ಮೇಲಿನ ಸ್ಥಳ ಅರ್ಥವಾಗಲಿಲ್ಲ. ಕಂಡಕ್ಟರ್ ಅನ್ನು ಕೇಳಿ.',
      mybus_on: 'ಸರಿ. ಪ್ರತಿ ಬಸ್ ಕಡೆಗೆ ಫೋನ್ ತೋರಿಸಿ. ನಾನು ಹೇಳುತ್ತೇನೆ.',
      mybus_off: 'ನನ್ನ ಬಸ್ ಮೋಡ್ ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
      mybus_not: 'ಇದು ನಿಮ್ಮ ಬಸ್ ಅಲ್ಲ.',
      mybus_yes: 'ಇದೇ ನಿಮ್ಮ ಬಸ್! {dest}. ಹತ್ತಿ.',
      conductor_show: 'ಫೋನ್ ಅನ್ನು ಕಂಡಕ್ಟರ್‌ಗೆ ತೋರಿಸಿ. ಬೀಪ್ ನಂತರ ಅವರು ಮಾತನಾಡುತ್ತಾರೆ.',
      conductor_said: 'ಕಂಡಕ್ಟರ್ ಹೇಳಿದರು: {text}',
      key_not_set: 'ಕೀ ಸೆಟ್ ಆಗಿಲ್ಲ. ಡೆಮೋ ಮೋಡ್ ನಡೆಯುತ್ತಿದೆ.',
      network: 'ಇಂಟರ್ನೆಟ್ ಅಥವಾ ಸೇವೆ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      no_camera: 'ಕ್ಯಾಮೆರಾ ತೆರೆಯಲಿಲ್ಲ. ಮಾದರಿ ಬೋರ್ಡ್ ಆಯ್ಕೆಮಾಡಿ.',
    },
  };
  for (const [lang, rows] of Object.entries(MORE)) {
    for (const [key, text] of Object.entries(rows)) (M[key] ||= {})[lang] = text;
  }

  // Spoken to the conductor. Always Malayalam, the local language.
  const CONDUCTOR_QUESTION = 'ഈ ബസ് {dest} പോകുമോ? ദയവായി പറയൂ.';

  function t(key, lang, vars) {
    const row = M[key] || {};
    let s = row[lang] || row.en || key;
    for (const [k, v] of Object.entries(vars || {})) s = s.split('{' + k + '}').join(v);
    return s;
  }

  const api = { LANGS, M, t, CONDUCTOR_QUESTION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BB_I18N = api;
})(typeof window !== 'undefined' ? window : globalThis);

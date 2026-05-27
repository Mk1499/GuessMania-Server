# Guess Game Server (Node + Socket.IO)

سيرفر اللعبة باستخدام Express + Socket.IO، يستمع على `0.0.0.0` ليكون متاحاً عبر شبكتك المحلية.

## التشغيل محليًا

```bash
cd server
npm install
npm run dev      # http://localhost:3001  و http://<IP-جهازك>:3001
```

ثم شغّل الواجهة من جذر المشروع:

```bash
# اجعل Vite يستمع على كل الواجهات
npm run dev -- --host 0.0.0.0
# أو
bun run dev --host 0.0.0.0
```

## الاختبار عبر الشبكة المحلية (HTTP بدون شهادات)

1. اعرف IP جهازك (مثلاً `192.168.1.10`):
   - macOS/Linux: `ipconfig getifaddr en0` أو `hostname -I`
   - Windows: `ipconfig`
2. شغّل السيرفر والواجهة كما بالأعلى.
3. من أي موبايل على نفس الواي فاي افتح:
   `http://192.168.1.10:3000` (أو المنفذ الذي يطبعه Vite).
4. الواجهة ستتصل تلقائياً بـ `http://192.168.1.10:3001` لأنها تشتقّ المضيف من عنوان الصفحة.

> ملاحظات مهمة:
> - استخدم **HTTP** على الجانبين (ليس HTTPS) — المتصفحات تمنع WebSocket من HTTPS إلى HTTP.
> - تأكد أن جدار الحماية يسمح بالمنفذين `3000` و `3001` على شبكتك المحلية.
> - بعض شبكات الواي فاي العامة تعزل الأجهزة (AP isolation) ولن تعمل — جرّب هوت سبوت من موبايلك.

## تجاوز يدوي

إذا رغبت بتثبيت عنوان السيرفر:

```
VITE_SOCKET_URL=http://192.168.1.10:3001
```

أعد تشغيل Vite بعد ضبط المتغير.

## النشر (Render / Railway / Fly.io)

ارفع مجلد `server/` كمشروع مستقل، أمر التثبيت `npm install`، أمر التشغيل `npm start`. سيستمع على `process.env.PORT`.

## بروتوكول الأحداث (مختصر)

- `room:create { name }` / `room:join { name, code }` / `room:switchTeam { team }`
- `game:start` / `round:start { word, imageUrl, guesserId }`
- `round:award { team }` / `round:skip`
- استقبال: `room:state`, `game:started`, `round:ended`, `error:msg`

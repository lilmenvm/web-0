// الإضافات بتتحفظ على نفس الجهاز والمتصفح (IndexedDB)
const dbReady = new Promise((res, rej) => {
    const r = indexedDB.open('malak-book', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
});

async function db(method, arg) {
    const d = await dbReady;
    return new Promise((res, rej) => {
        const tx = d.transaction('items', method === 'getAll' ? 'readonly' : 'readwrite');
        const req = tx.objectStore('items')[method](arg);
        tx.oncomplete = () => res(req.result);
        tx.onerror = tx.onabort = () => rej(tx.error);
    });
}

const $ = (id) => document.getElementById(id);
const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
};

function deleteButton(item, el) {
    const b = make('button', 'del-btn', '×');
    b.type = 'button';
    b.setAttribute('aria-label', 'مسح');
    b.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('تمسحيه؟')) return;
        await db('delete', item.id);
        if (item.type === 'media') location.reload();
        else { el.remove(); updateBadge(); }
    };
    return b;
}

function showMedia(item) {
    const url = URL.createObjectURL(item.file);
    const card = make('div', 'photo-card glass-card');
    if (item.file.type.startsWith('video/')) {
        const v = make('video');
        v.src = url;
        v.controls = true;
        v.playsInline = true;
        v.onplay = () => pauseAudio();
        card.append(v);
    } else {
        const img = make('img');
        img.src = url;
        img.alt = 'ذكرى';
        const index = photoList.push(url) - 1;
        card.onclick = () => openLightbox(index);
        card.append(img);
    }
    card.append(deleteButton(item, card));
    $('gallery-grid').append(card);
}

function showDate(item) {
    const list = document.querySelector('.timeline-zigzag');
    const right = list.children.length % 2 === 0;
    const row = make('div', 'zigzag-row ' + (right ? 'right-side' : 'left-side'));
    const card = make('div', 'zigzag-card glass-card');
    card.append(make('span', 'date-badge', item.date.split('-').reverse().join(' / ')), make('p', '', item.text));
    card.append(deleteButton(item, row));
    const node = make('div', 'zigzag-node');
    const spacer = make('div', 'zigzag-spacer');
    row.append(...(right ? [card, node, spacer] : [spacer, node, card]));
    list.append(row);
}

function showMessage(item) {
    const li = make('li');
    li.append(make('strong', '', item.from), make('p', '', item.text), make('small', '', new Date(item.time).toLocaleString('ar-EG')));
    li.append(deleteButton(item, li));
    $('msg-list').prepend(li);
}

async function updateBadge() {
    const n = (await db('getAll')).filter((i) => i.type === 'message' && !i.read).length;
    $('badge').textContent = n;
    $('badge').hidden = !n;
}

const failed = () => alert('الحفظ منفعش. ممكن المساحة خلصت أو المتصفح في الوضع الخفي.');

async function add(item, show) {
    try {
        item.id = await db('add', item);
        show(item);
        return true;
    } catch (e) {
        failed();
        return false;
    }
}

$('media-input').onchange = async (e) => {
    for (const file of e.target.files) await add({ type: 'media', file }, showMedia);
    e.target.value = '';
};

$('date-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const ok = await add({ type: 'date', date: form.date.value, text: form.text.value.trim() }, showDate);
    if (ok) { form.reset(); $('date-dialog').close(); }
};

$('msg-form').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const item = { type: 'message', from: form.from.value.trim(), text: form.text.value.trim(), time: Date.now(), read: false };
    if (await add(item, showMessage)) {
        form.reset();
        $('inbox-dialog').close();
        updateBadge();
    }
};

$('inbox-btn').onclick = async () => {
    $('inbox-dialog').showModal();
    for (const item of await db('getAll')) {
        if (item.type === 'message' && !item.read) await db('put', { ...item, read: true });
    }
    updateBadge();
};

document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => $(b.dataset.open).showModal(); });
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });

// زرار الرسايل يظهر بعد ما الموقع يتفتح بس
const syncFab = () => { $('inbox-btn').hidden = mainContent.classList.contains('hidden'); };
new MutationObserver(syncFab).observe(mainContent, { attributes: true });
syncFab();

db('getAll').then((items) => {
    items.forEach((i) => ({ media: showMedia, date: showDate, message: showMessage })[i.type](i));
    updateBadge();
}).catch(failed);

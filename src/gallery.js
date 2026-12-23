// The tour uses only the current registry. A withdrawn piece disappears on the next page load.
export function collection(items) {
  const priority = ['p018', 'p015', 'p003', 'p013', 'p001'];
  const photos = items.filter((item) => item.built && item.preview?.endsWith('.jpg'));
  return [
    ...priority.map((id) => photos.find((item) => item.id === id)).filter(Boolean),
    ...photos.filter((item) => !priority.includes(item.id)),
  ].slice(0, 5);
}

export function matchesPlot(item, tier, query) {
  const matchesTier =
    tier === 'all' ||
    tier === item.tier ||
    (tier === 'built' && item.built) ||
    (tier === 'open' && !item.built);
  return (
    matchesTier &&
    [item.id, item.part?.title, item.title, item.builder].some((value) =>
      value?.toLowerCase().includes(query.trim().toLowerCase()),
    )
  );
}

export function mountGallery(items, choose) {
  const photos = collection(items);
  const gallery = document.getElementById('portraits');
  const photo = document.getElementById('tour-photo');
  const caption = document.getElementById('tour-link');
  const number = document.getElementById('page-number');
  const slides = [
    { preview: photo.src, title: caption.textContent, alt: photo.alt },
    ...photos.slice(0, 4).map((item) => ({
      id: item.id,
      preview: item.preview,
      title: item.part.title,
      alt: item.part.note,
    })),
  ];
  let current = 0;
  const show = (offset) => {
    current = (current + offset + slides.length) % slides.length;
    const slide = slides[current];
    photo.src = slide.preview;
    photo.alt = slide.alt;
    caption.href = '#' + (slide.id || 'city-model');
    caption.textContent = slide.title;
    number.textContent = [current + 1, slides.length].map((n) => String(n).padStart(2, '0')).join(' / ');
  };
  show(0);
  document.getElementById('previous').addEventListener('click', () => show(-1));
  document.getElementById('next').addEventListener('click', () => show(1));
  caption.addEventListener('click', (event) => {
    const { id } = slides[current];
    if (id) {
      event.preventDefault();
      choose(id);
    }
  });
  for (const item of photos) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'portrait';
    const image = document.createElement('img');
    image.src = item.preview;
    image.alt = '';
    image.loading = 'lazy';
    const label = document.createElement('span');
    label.textContent = `${item.id}  /  ${item.geometry.height_m} m`;
    button.append(image, label, item.part.title);
    button.addEventListener('click', () => choose(item.id));
    gallery.appendChild(button);
  }
}

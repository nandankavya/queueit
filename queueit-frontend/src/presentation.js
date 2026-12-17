// Keep account identifiers and all submitted values intact.
const labels = new Set([
  "Mira Anand (Demo)",
  "Dev Kapoor (Demo)",
  "Riya Dhar (Demo)",
  "Karan Shah (Demo)",
  "Sana Bhasin (Demo)",
  "Arjun Ray (Demo)",
  "Aarav Bhat (Demo)",
  "Isha Malik (Demo)",
  "Kabir Sen (Demo)",
  "Anya Roy (Demo)",
  "Vihaan Rao (Demo)",
  "Naina Sood (Demo)",
  "Willow & Wave (Demo)",
  "Paper Kite Studio (Demo)",
  "Spoke & Gear (Demo)",
  "Mango Leaf Kitchen (Demo)",
  "Orchid Lane Spa (Demo)",
  "Blue Oak Fitness (Demo)"
]);

export function displayFields(key, value) {
  if (['name', 'venueName', 'ownerName', 'customerName', 'userName'].includes(key) && labels.has(value)) {
    return value.slice(0, -' (Demo)'.length);
  }
  if (key === 'description' && value === 'Fictional sample venue for QueueIt demonstrations. No in-person service.') {
    return 'Practice bookings only. No in-person service.';
  }
  return value;
}

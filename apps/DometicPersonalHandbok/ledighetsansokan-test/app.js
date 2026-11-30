"use strict";

const testManagers = new Map([
  ["000101", { name: "Testchef Produktion", email: "produktion@example.invalid" }],
  ["000202", { name: "Testchef Logistik", email: "logistik@example.invalid" }],
]);

const dayInMilliseconds = 86_400_000;
const dateInStockholm = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeZone: "Europe/Stockholm",
});

const form = document.getElementById("leave-form");
const employee = document.getElementById("employee");
const employeeName = document.getElementById("employee-name");
const startDate = document.getElementById("start-date");
const endDate = document.getElementById("end-date");
const leaveType = document.getElementById("leave-type");
const pay = document.getElementById("pay");
const comment = document.getElementById("comment");
const periodError = document.getElementById("period-error");
const workdaysOutput = document.getElementById("workdays");
const calendarDaysOutput = document.getElementById("calendar-days");
const recipientName = document.getElementById("recipient-name");
const recipientEmail = document.getElementById("recipient-email");
const preview = document.getElementById("preview");
const fillExample = document.getElementById("fill-example");
const previewButton = document.getElementById("preview-button");

function countDays(start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;

  const calendarDays = (end - start) / dayInMilliseconds + 1;
  const firstWeekday = new Date(start).getUTCDay();
  let workdays = Math.floor(calendarDays / 7) * 5;

  for (let offset = 0; offset < calendarDays % 7; offset += 1) {
    const weekday = (firstWeekday + offset) % 7;
    if (weekday >= 1 && weekday <= 5) workdays += 1;
  }

  return { workdays, calendarDays };
}

function updatePeriod() {
  endDate.setCustomValidity("");
  const datesReversed = endDate.valueAsNumber < startDate.valueAsNumber;
  const message = datesReversed ? "Slutdatum måste vara samma dag som startdatum eller senare." : "";
  endDate.setCustomValidity(message);
  endDate.setAttribute("aria-invalid", String(datesReversed));
  periodError.textContent = message;
  periodError.hidden = !message;

  const days = startDate.validity.valid && endDate.validity.valid
    ? countDays(startDate.valueAsNumber, endDate.valueAsNumber)
    : null;
  workdaysOutput.textContent = days ? days.workdays.toLocaleString("sv-SE") : "–";
  calendarDaysOutput.textContent = days ? days.calendarDays.toLocaleString("sv-SE") : "–";
  return days;
}

function updateRecipient() {
  const number = employee.value.trim();
  const manager = testManagers.get(number);
  employee.setCustomValidity(number && !manager ? "Använd testnummer 000101 eller 000202." : "");

  if (manager) {
    recipientName.textContent = manager.name;
    recipientEmail.textContent = manager.email;
    return manager;
  }

  recipientName.textContent = "Inväntar testnummer";
  recipientEmail.textContent = "Ange 000101 eller 000202 i formuläret.";
  return null;
}

function updateEmployeeName() {
  const isWhitespace = employeeName.value && !employeeName.value.trim();
  employeeName.setCustomValidity(isWhitespace ? "Fyll i ett fiktivt namn." : "");
}

function hidePreview() {
  if (preview.hidden) return;
  preview.hidden = true;
  document.getElementById("email-to").textContent = "";
  document.getElementById("email-subject").textContent = "";
  document.getElementById("email-body").textContent = "";
}

employee.addEventListener("input", updateRecipient);
employeeName.addEventListener("input", updateEmployeeName);
startDate.addEventListener("input", updatePeriod);
endDate.addEventListener("input", updatePeriod);
form.addEventListener("input", hidePreview);

fillExample.addEventListener("click", () => {
  const today = new Date(dateInStockholm.format(new Date()) + "T00:00:00Z");
  const daysUntilFriday = (5 - today.getUTCDay() + 7) % 7;
  const friday = today.getTime() + daysUntilFriday * dayInMilliseconds;

  employee.value = "000101";
  employeeName.value = "Alex Test";
  startDate.valueAsNumber = friday;
  endDate.valueAsNumber = friday + 3 * dayInMilliseconds;
  leaveType.value = "Semester";
  pay.value = "Betald";
  comment.value = "";

  updateRecipient();
  updateEmployeeName();
  updatePeriod();
  hidePreview();
});

form.addEventListener("submit", event => {
  event.preventDefault();

  const manager = updateRecipient();
  const days = updatePeriod();
  updateEmployeeName();
  if (!form.reportValidity() || !manager || !days) return;

  const name = employeeName.value.trim();
  const details = [
    "Det här är ett testmejl från den digitala ledighetsansökan.",
    "",
    `Namn: ${name}`,
    `Anställningsnummer: ${employee.value.trim()}`,
    `Ledighetsorsak: ${leaveType.value}`,
    `Från och med: ${startDate.value}`,
    `Till och med: ${endDate.value}`,
    `Arbetsdagar: ${days.workdays.toLocaleString("sv-SE")}`,
    `Kalenderdagar: ${days.calendarDays.toLocaleString("sv-SE")}`,
  ];
  if (pay.value) details.push(`Ersättning: ${pay.value}`);
  if (comment.value.trim()) details.push("", `Kommentar: ${comment.value.trim()}`);
  details.push("", `Ansökningsdatum: ${dateInStockholm.format(new Date())}`);

  document.getElementById("email-to").textContent = `${manager.name} <${manager.email}>`;
  document.getElementById("email-subject").textContent = `[TEST] Ledighetsansökan – ${name}`;
  document.getElementById("email-body").textContent = details.join("\n");
  preview.hidden = false;
  preview.focus();
});

updateRecipient();
updatePeriod();
fillExample.disabled = false;
previewButton.disabled = false;

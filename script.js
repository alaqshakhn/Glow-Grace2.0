(() => {
    "use strict";

    const STORAGE_KEY = "glow_grace_bookings_v1";

    function getLocalTodayISO() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const day = String(now.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function normalizePhone(raw) {
        const digits = raw.replace(/\D/g, "");
        if (digits.length === 12 && digits.startsWith("91")) {
            return digits.slice(2);
        }
        if (digits.length === 11 && digits.startsWith("0")) {
            return digits.slice(1);
        }
        return digits;
    }

    function parseLocalDate(dateStr) {
        const parts = dateStr.split("-").map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
        return new Date(parts[0], parts[1] - 1, parts[2]);
    }

    function formatDisplayDate(dateStr) {
        const parsed = parseLocalDate(dateStr);
        if (!parsed) return dateStr;
        return parsed.toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function formatDisplayTime(timeStr) {
        const [hourStr, minuteStr] = timeStr.split(":");
        const hour = Number(hourStr);
        const minute = Number(minuteStr);
        if (Number.isNaN(hour) || Number.isNaN(minute)) return timeStr;
        const period = hour >= 12 ? "PM" : "AM";
        const hour12 = hour % 12 || 12;
        return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
    }

    function readSavedBookings() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function writeSavedBookings(bookings) {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
        } catch {
            // Ignore storage errors in restricted browsing modes
        }
    }

    function initNavigation() {
        const toggle = document.querySelector(".nav-toggle");
        const menu = document.getElementById("primary-nav");
        if (!toggle || !menu) return;

        const closeMenu = () => {
            menu.classList.remove("is-open");
            toggle.setAttribute("aria-expanded", "false");
        };

        toggle.addEventListener("click", () => {
            const isOpen = menu.classList.toggle("is-open");
            toggle.setAttribute("aria-expanded", String(isOpen));
        });

        menu.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", closeMenu);
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && menu.classList.contains("is-open")) {
                closeMenu();
                toggle.focus();
            }
        });

        document.addEventListener("click", (event) => {
            if (
                menu.classList.contains("is-open") &&
                !menu.contains(event.target) &&
                !toggle.contains(event.target)
            ) {
                closeMenu();
            }
        });
    }

    function initScrollSpy() {
        const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
        if (!navLinks.length || typeof IntersectionObserver === "undefined") return;

        const sectionMap = new Map();
        navLinks.forEach((link) => {
            const targetId = link.getAttribute("href").slice(1);
            const section = document.getElementById(targetId);
            if (section) {
                sectionMap.set(section, link);
            }
        });

        if (!sectionMap.size) return;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    navLinks.forEach((link) => link.classList.remove("is-active"));
                    const activeLink = sectionMap.get(entry.target);
                    if (activeLink) activeLink.classList.add("is-active");
                });
            },
            { rootMargin: "-35% 0px -55% 0px" }
        );

        sectionMap.forEach((_, section) => observer.observe(section));
    }

    function selectServiceOption(selectEl, serviceName) {
        if (!selectEl || !serviceName) return;
        const match = Array.from(selectEl.options).find(
            (opt) => opt.value.toLowerCase() === serviceName.toLowerCase()
        );
        if (match) {
            selectEl.value = match.value;
            selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }

    function initBookingPrefill() {
        const serviceSelect = document.getElementById("service");
        const messageInput = document.getElementById("message");
        if (!serviceSelect) return;

        const params = new URLSearchParams(window.location.search);
        const requestedService = params.get("service");
        const requestedStyle = params.get("style");

        if (requestedService) {
            selectServiceOption(serviceSelect, requestedService);
        }
        if (requestedStyle && messageInput && !messageInput.value.trim()) {
            messageInput.value = `Interested in: ${requestedStyle}`;
        }

        document.querySelectorAll("[data-book-service]").forEach((trigger) => {
            trigger.addEventListener("click", () => {
                const chosen = trigger.getAttribute("data-book-service");
                selectServiceOption(serviceSelect, chosen);
            });
        });
    }

    function initBookingForm() {
        const form = document.getElementById("bookingForm");
        if (!form) return;

        const nameInput = document.getElementById("name");
        const phoneInput = document.getElementById("phone");
        const serviceInput = document.getElementById("service");
        const dateInput = document.getElementById("date");
        const timeInput = document.getElementById("time");
        const messageInput = document.getElementById("message");
        const confirmationEl = document.getElementById("bookingConfirmation");
        const savedListEl = document.getElementById("savedBookings");

        const todayISO = getLocalTodayISO();
        dateInput.min = todayISO;

        const setFieldError = (input, message) => {
            const group = input.closest(".input-group");
            const errorSpan = document.getElementById(`${input.id}-error`);
            if (group) {
                group.classList.toggle("has-error", Boolean(message));
            }
            if (errorSpan) {
                errorSpan.textContent = message;
            }
        };

        const validateField = (input) => {
            const value = input.value.trim();

            if (input === nameInput) {
                if (value.length < 2) {
                    setFieldError(input, "Please enter your full name (at least 2 characters).");
                    return false;
                }
                setFieldError(input, "");
                return true;
            }

            if (input === phoneInput) {
                const normalized = normalizePhone(value);
                if (!/^\d{10}$/.test(normalized)) {
                    setFieldError(input, "Please enter a valid 10-digit mobile number.");
                    return false;
                }
                setFieldError(input, "");
                return true;
            }

            if (input === serviceInput) {
                if (!value) {
                    setFieldError(input, "Please select a beauty service.");
                    return false;
                }
                setFieldError(input, "");
                return true;
            }

            if (input === dateInput) {
                if (!value) {
                    setFieldError(input, "Please choose an appointment date.");
                    return false;
                }
                if (value < getLocalTodayISO()) {
                    setFieldError(input, "Please select today or a future date.");
                    return false;
                }
                setFieldError(input, "");
                return true;
            }

            if (input === timeInput) {
                if (!value) {
                    setFieldError(input, "Please choose a preferred time.");
                    return false;
                }
                const selectedDate = parseLocalDate(dateInput.value);
                const isSunday = selectedDate ? selectedDate.getDay() === 0 : false;
                const minTime = isSunday ? "11:00" : "10:00";
                const maxTime = isSunday ? "17:00" : "20:00";

                if (value < minTime || value > maxTime) {
                    const hoursLabel = isSunday ? "11:00 AM – 5:00 PM" : "10:00 AM – 8:00 PM";
                    setFieldError(input, `Please pick a slot within studio hours (${hoursLabel}).`);
                    return false;
                }

                if (dateInput.value === getLocalTodayISO()) {
                    const now = new Date();
                    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
                    if (value <= nowHHMM) {
                        setFieldError(input, "Please choose an upcoming time slot for today.");
                        return false;
                    }
                }

                setFieldError(input, "");
                return true;
            }

            return true;
        };

        const requiredInputs = [nameInput, phoneInput, serviceInput, dateInput, timeInput];

        requiredInputs.forEach((input) => {
            input.addEventListener("input", () => {
                if (input.closest(".input-group")?.classList.contains("has-error")) {
                    validateField(input);
                }
            });
            input.addEventListener("change", () => {
                validateField(input);
                if (input === dateInput && timeInput.value) {
                    validateField(timeInput);
                }
            });
        });

        const renderConfirmation = (booking) => {
            if (!confirmationEl) return;
            confirmationEl.innerHTML = "";

            const badge = document.createElement("span");
            badge.className = "booking-ref-badge";
            badge.textContent = `Reference: ${booking.id}`;

            const heading = document.createElement("h3");
            heading.textContent = "Appointment Request Received";

            const details = document.createElement("p");
            details.textContent = `Thank you, ${booking.name}! We have noted your ${booking.service} request for ${formatDisplayDate(booking.date)} at ${formatDisplayTime(booking.time)}.`;

            const followUp = document.createElement("p");
            followUp.textContent = `Our studio team will confirm availability on ${booking.phone}.`;

            confirmationEl.append(badge, heading, details, followUp);
            confirmationEl.hidden = false;
        };

        const renderSavedBookings = () => {
            if (!savedListEl) return;
            const bookings = readSavedBookings();
            savedListEl.innerHTML = "";

            if (!bookings.length) {
                savedListEl.hidden = true;
                return;
            }

            const title = document.createElement("h3");
            title.textContent = "Your Saved Appointment Requests";
            savedListEl.appendChild(title);

            bookings.forEach((booking) => {
                const row = document.createElement("div");
                row.className = "saved-booking-item";

                const meta = document.createElement("div");
                meta.className = "saved-booking-meta";

                const strong = document.createElement("strong");
                strong.textContent = `${booking.service} (${booking.id})`;

                const sub = document.createElement("div");
                sub.textContent = `${formatDisplayDate(booking.date)} at ${formatDisplayTime(booking.time)} · ${booking.name}`;

                meta.append(strong, sub);

                const cancelBtn = document.createElement("button");
                cancelBtn.type = "button";
                cancelBtn.className = "cancel-booking-btn";
                cancelBtn.textContent = "Remove";
                cancelBtn.addEventListener("click", () => {
                    const updated = readSavedBookings().filter((item) => item.id !== booking.id);
                    writeSavedBookings(updated);
                    renderSavedBookings();
                });

                row.append(meta, cancelBtn);
                savedListEl.appendChild(row);
            });

            savedListEl.hidden = false;
        };

        form.addEventListener("submit", (event) => {
            event.preventDefault();

            let firstInvalid = null;
            requiredInputs.forEach((input) => {
                const isValid = validateField(input);
                if (!isValid && !firstInvalid) {
                    firstInvalid = input;
                }
            });

            if (firstInvalid) {
                firstInvalid.focus();
                return;
            }

            const booking = {
                id: `GG-${Math.floor(100000 + Math.random() * 900000)}`,
                name: nameInput.value.trim(),
                phone: normalizePhone(phoneInput.value.trim()),
                service: serviceInput.value,
                date: dateInput.value,
                time: timeInput.value,
                message: messageInput ? messageInput.value.trim() : "",
                createdAt: new Date().toISOString()
            };

            const existing = readSavedBookings();
            const updated = [booking, ...existing].slice(0, 5);
            writeSavedBookings(updated);

            renderConfirmation(booking);
            renderSavedBookings();
            form.reset();
            dateInput.min = getLocalTodayISO();
            confirmationEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });

        renderSavedBookings();
    }

    function initLookbookFilters() {
        const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
        const cards = Array.from(document.querySelectorAll(".gallery-card[data-category]"));
        if (!filterButtons.length || !cards.length) return;

        filterButtons.forEach((button) => {
            button.addEventListener("click", () => {
                const filter = button.getAttribute("data-filter");
                filterButtons.forEach((btn) => btn.classList.remove("is-active"));
                button.classList.add("is-active");

                cards.forEach((card) => {
                    const categories = (card.getAttribute("data-category") || "").split(/\s+/);
                    const matches = filter === "all" || categories.includes(filter);
                    card.hidden = !matches;
                });
            });
        });
    }

    function initLightbox() {
        const lightbox = document.getElementById("lightbox");
        const lightboxImg = document.getElementById("lightboxImage");
        const lightboxTitle = document.getElementById("lightboxTitle");
        if (!lightbox || !lightboxImg || !lightboxTitle) return;

        let lastTrigger = null;

        const closeLightbox = () => {
            lightbox.hidden = true;
            lightboxImg.src = "";
            lightboxImg.alt = "";
            if (lastTrigger) {
                lastTrigger.focus();
                lastTrigger = null;
            }
        };

        document.querySelectorAll("[data-lightbox-src]").forEach((trigger) => {
            trigger.addEventListener("click", () => {
                const src = trigger.getAttribute("data-lightbox-src");
                const title = trigger.getAttribute("data-lightbox-title") || "";
                const innerImg = trigger.querySelector("img");
                lastTrigger = trigger;

                lightboxImg.src = src;
                lightboxImg.alt = innerImg ? innerImg.alt : title;
                lightboxTitle.textContent = title;
                lightbox.hidden = false;

                const closeBtn = lightbox.querySelector(".lightbox-close");
                if (closeBtn) closeBtn.focus();
            });
        });

        lightbox.querySelectorAll("[data-lightbox-close]").forEach((el) => {
            el.addEventListener("click", closeLightbox);
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !lightbox.hidden) {
                closeLightbox();
            }
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        initNavigation();
        initScrollSpy();
        initBookingPrefill();
        initBookingForm();
        initLookbookFilters();
        initLightbox();
    });
})();

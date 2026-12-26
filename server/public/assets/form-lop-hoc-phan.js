(() => {
  "use strict";
  window.FormLopHocPhan = ({ $, state, api, taiDanhSachHocPhan, go, message, mutate, fold, button }) => {
    let catalog = null, loading = false, pending = null, uncertain = false;
    let selectedSubject = null, suggestions = [], activeSuggestion = -1, suppressFocus = false;
    let selectedClasses = new Set(), warningKey = "", scheduleId = 0;
    let majorSuggestions = [], activeMajor = -1;
    const dialog = $("course-dialog");
    const { cungHocPhan } = window.NhanDienHocPhan;
    const periodsFor = (item) => item.periods || (item.year ? [{ year: item.year, term: item.term }] : []);
    const matchesPeriod = (item, year, term) => periodsFor(item).some((period) =>
      (year === "all" || String(period.year) === year) && (term === "all" || String(period.term) === term));
    const say = (text, kind = "error") => message("course-form-message", text, kind);
    const classes = () => state.classes.filter((item) => selectedClasses.has(item.id));
    const classIds = () => !$("course-enrollment-later").checked ? classes().map((item) => item.id) : [];
    const invalid = (fieldId, text) => Object.assign(new Error(text), { fieldId });
    function clearFieldErrors() {
      dialog.querySelectorAll("[data-field-error]").forEach((item) => item.remove());
      dialog.querySelectorAll("[aria-invalid]").forEach((item) => item.removeAttribute("aria-invalid"));
    }
    function showFieldError(error) {
      const field = $(error.fieldId);
      if (!field) { say(error.message); return; }
      field.setAttribute("aria-invalid", "true");
      const hint = document.createElement("p"); hint.dataset.fieldError = ""; hint.className = "field-error";
      hint.textContent = error.message;
      (field.closest(".enrollment-modes")?.parentElement || field.closest("label") || field.parentElement).append(hint);
      field.focus();
    }
    const selectedYear = () => $("offering-year").value === "custom" ? $("custom-year").value.trim() : $("offering-year").value;
    const matchesMajor = (item) => $("course-major").value === "all" || item.majorIds.includes($("course-major").value);
    const subject = () => {
      if (selectedSubject === "custom") {
        const name = $("custom-subject-name").value.trim(), code = $("custom-subject-code").value.trim();
        if (!name || name.length > 150) throw invalid("custom-subject-name", "Nhập tên môn học.");
        if (code && !/^(?:\d{6}|\d{3}\.\d{2})$/.test(code)) throw invalid("custom-subject-code", "Mã môn gồm 6 chữ số hoặc dạng 191.00.");
        return { name, code };
      }
      if (!selectedSubject || $("subject-search").value !== subjectLabel(selectedSubject)) throw invalid("subject-search", "Chọn một môn trong danh sách gợi ý.");
      return selectedSubject;
    };
    const subjectLabel = (item) => item.code + " — " + item.name;
    function payload() {
      const item = subject();
      const group = Number($("course-group").value === "custom" ? $("custom-group").value : $("course-group").value);
      if (!Number.isInteger(group) || group < 1 || group > 999) throw invalid("custom-group", "Nhập số nhóm từ 1 đến 999.");
      const notes = [...$("course-schedule-rows").children].map((row) => {
        const start = Number(row.querySelector("[data-schedule=start]").value);
        const end = Number(row.querySelector("[data-schedule=end]").value);
        if (end < start) throw new Error("Tiết kết thúc phải bằng hoặc lớn hơn tiết bắt đầu.");
        return row.querySelector("[data-schedule=day]").value + ", tiết " + start + "–" + end;
      }).join("; ");
      if (notes.length > 200) throw new Error("Lịch học vượt quá 200 ký tự.");
      const year = selectedYear(), term = $("offering-term").value;
      if (!/^20\d{2}$/.test(year) || Number(year) > 2098) throw invalid("custom-year", "Nhập năm bắt đầu từ 2000 đến 2098.");
      if (!["1", "2", "he"].includes(term)) throw invalid("offering-term", "Chọn học kỳ mở lớp.");
      return {
        subjectName: item.name, subjectCode: item.code,
        name: "Nhóm " + String(group).padStart(2, "0"),
        semester: "Học kỳ " + (term === "he" ? "hè" : term) + " — Năm học " + year + "–" + (Number(year) + 1),
        scheduleNote: notes,
      };
    }
    function closeSuggestions() {
      $("subject-results").hidden = true;
      $("subject-search").setAttribute("aria-expanded", "false");
      $("subject-search").removeAttribute("aria-activedescendant");
      activeSuggestion = -1;
    }
    function chooseSubject(item) {
      selectedSubject = item;
      $("subject-search").value = item === "custom" ? "Môn chưa có trong danh mục" : subjectLabel(item);
      closeSuggestions(); clearFieldErrors(); showSubject(); say("", "success"); renderSummary();
      if (item === "custom") $("custom-subject-name").focus();
    }
    function showSubject() {
      $("custom-subject-fields").hidden = selectedSubject !== "custom";
      const major = catalog?.majors.find((item) => item.id === $("course-major").value);
      let text = "";
      if (selectedSubject === "custom") text = "Môn này chưa được thêm vào danh mục chung.";
      else if (selectedSubject?.demo) text = "Môn và mã minh họa, không phải dữ liệu chính thức TVU.";
      else if (major?.demo || $("course-major").value === "all") text = "Có môn minh họa cho Luật, Điện và Cơ khí.";
      else if (loading) text = "Đang tải danh mục môn…";
      $("subject-info").textContent = text;
      $("subject-info").hidden = !text;
    }
    function highlightSuggestion() {
      const options = [...$("subject-results").querySelectorAll("[role=option]")];
      options.forEach((option, index) => option.setAttribute("aria-selected", String(index === activeSuggestion)));
      if (options[activeSuggestion]) {
        $("subject-search").setAttribute("aria-activedescendant", options[activeSuggestion].id);
        options[activeSuggestion].scrollIntoView({ block: "nearest" });
      }
    }
    function renderSubjects(showList = false) {
      const year = $("curriculum-year").value, term = $("curriculum-term").value;
      const input = $("subject-search"), exactSelection = selectedSubject && (selectedSubject === "custom" ?
        input.value === "Môn chưa có trong danh mục" : input.value === subjectLabel(selectedSubject));
      const query = exactSelection ? "" : fold(input.value.trim());
      const items = (catalog?.subjects || []).filter((item) => matchesMajor(item) && ((year === "all" && term === "all") || matchesPeriod(item, year, term)) &&
        fold(item.code + " " + item.name).includes(query));
      $("subject-results").replaceChildren();
      suggestions = catalog ? [...items, "custom"] : [];
      if (!items.length && catalog) {
        const text = document.createElement("div"); text.className = "no-subject";
        text.textContent = "Không có môn phù hợp. Có thể đổi bộ lọc hoặc thêm môn khác.";
        $("subject-results").append(text);
      }
      suggestions.forEach((item, index) => {
        const option = button("", () => chooseSubject(item));
        if (item === "custom") option.textContent = "+ Môn chưa có trong danh mục…";
        else {
          const name = document.createElement("strong"); name.textContent = item.name;
          const meta = document.createElement("span"); meta.className = "subject-option-meta";
          meta.textContent = item.code + (item.demo ? " · Minh họa" : "");
          option.append(name, meta);
        }
        option.id = "subject-suggestion-" + index; option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false"); option.tabIndex = -1;
        option.onmousedown = (event) => event.preventDefault();
        $("subject-results").append(option);
      });
      showSubject();
      if (showList && catalog && !state.mutation && !pending && !uncertain) {
        $("subject-results").hidden = false; input.setAttribute("aria-expanded", "true");
        activeSuggestion = Math.max(0, suggestions.indexOf(selectedSubject)); highlightSuggestion();
      } else closeSuggestions();
    }
    function changeCurriculumFilter() {
      if (selectedSubject && selectedSubject !== "custom") {
        const year = $("curriculum-year").value, term = $("curriculum-term").value;
        if (!(year === "all" && term === "all") && !matchesPeriod(selectedSubject, year, term)) {
          selectedSubject = null; $("subject-search").value = "";
        }
      }
      clearFieldErrors(); say("", "success"); renderSubjects(); renderSummary();
      $("subject-search").focus();
    }
    function highlightMajor() {
      const options = [...$("course-major-options").querySelectorAll("[role=option]")];
      options.forEach((option, index) => option.setAttribute("aria-selected", String(index === activeMajor)));
      if (options[activeMajor]) {
        $("course-major-search").setAttribute("aria-activedescendant", options[activeMajor].id);
        options[activeMajor].scrollIntoView({ block: "nearest" });
      } else $("course-major-search").removeAttribute("aria-activedescendant");
    }
    function renderMajors() {
      const query = fold($("course-major-search").value.trim());
      majorSuggestions = [...$("course-major").options].filter((item) =>
        fold(item.textContent + " " + item.value.replaceAll("-", " ")).includes(query));
      $("course-major-options").replaceChildren();
      majorSuggestions.forEach((item, index) => {
        const option = button(item.textContent, () => chooseMajor(item.value));
        option.id = "major-suggestion-" + index; option.setAttribute("role", "option");
        option.dataset.chosen = String(item.value === $("course-major").value);
        option.tabIndex = -1; option.onmousedown = (event) => event.preventDefault();
        $("course-major-options").append(option);
      });
      if (!majorSuggestions.length) {
        const empty = document.createElement("p"); empty.className = "empty-options";
        empty.textContent = "Không tìm thấy ngành phù hợp.";
        $("course-major-options").append(empty);
      }
      activeMajor = majorSuggestions.length ? 0 : -1; highlightMajor();
    }
    function closeMajorMenu() {
      $("course-major-menu").open = false;
      $("course-major-search").setAttribute("aria-expanded", "false");
      $("course-major-search").removeAttribute("aria-activedescendant");
      activeMajor = -1;
    }
    function chooseMajor(id) {
      if ($("course-fields").disabled) return;
      $("course-major").value = id;
      $("course-major").onchange();
      closeMajorMenu();
      $("course-major-menu").querySelector("summary").focus();
    }
    function renderClassSelection() {
      const selected = classes();
      $("create-class-count").textContent = selected.length ? "Đã chọn " + selected.length + " lớp" : "Chọn lớp sinh viên";
      $("create-class-selected").replaceChildren();
      for (const item of selected) {
        const tag = button(item.code + " ×", () => {
          selectedClasses.delete(item.id); clearFieldErrors(); renderClasses(); renderSummary();
        });
        tag.setAttribute("aria-label", "Bỏ lớp " + item.code);
        $("create-class-selected").append(tag);
      }
    }
    function renderClasses() {
      const query = fold($("create-class-search").value.trim());
      $("create-class-options").replaceChildren();
      const items = state.classes.filter((item) => fold(item.code + " " + item.name).includes(query));
      for (const item of items) {
        const label = document.createElement("label"); label.className = "check-option";
        const check = document.createElement("input"); check.type = "checkbox"; check.value = item.id;
        check.checked = selectedClasses.has(item.id);
        check.onchange = () => {
          if (check.checked) selectedClasses.add(item.id); else selectedClasses.delete(item.id);
          clearFieldErrors(); say("", "success");
          warningKey = ""; renderSummary();
        };
        check.setAttribute("aria-label", item.code + " · " + item.name);
        const text = document.createElement("span"), code = document.createElement("strong");
        code.textContent = item.code; text.append(code);
        if (item.name !== item.code) { const name = document.createElement("span"); name.className = "class-option-name"; name.textContent = item.name; text.append(name); }
        label.append(check, text); $("create-class-options").append(label);
      }
      if (!items.length) $("create-class-options").textContent = state.classes.length ? "Không có lớp phù hợp tìm kiếm." : "Chưa có lớp sinh viên. Chọn thêm sinh viên sau hoặc nhờ ADMIN chuẩn bị lớp.";
      renderClassSelection();
    }
        function duplicates(data) {
      return state.courses.filter(
        (item) => cungHocPhan(item, data)
      );
    }
        function renderSummary() {
      $("create-class-picker").hidden =
        $("course-enrollment-later").checked;

      renderClassSelection();
      try {
        const data = payload();
        const matches = duplicates(data);

        warningKey = matches
          .map((item) => item.id)
          .sort()
          .join(",");

        $("course-duplicate-warning").hidden =
          matches.length === 0;

        $("course-duplicate-links").replaceChildren();

        for (const item of matches) {
          const existingButton = button(
            "Vào học phần · " + item.name,
            () => {
              dialog.close();

              go(
                "/course/" +
                item.id +
                "/students"
              );
            }
          );

          $("course-duplicate-links").append(existingButton);
        }
      } catch (error) {
        warningKey = "";

        $("course-duplicate-warning").hidden = true;
        $("course-duplicate-links").replaceChildren();
      }

      syncControls();
    }
    function syncControls() {
      const locked = state.mutation || Boolean(pending) || uncertain || loading;
      $("course-fields").disabled = locked;
      $("course-create-submit").hidden = Boolean(pending) || uncertain;
      $("course-create-submit").disabled = locked || !catalog || Boolean(warningKey);
      if (locked) { closeSuggestions(); closeMajorMenu(); $("create-class-menu").open = false; }
      $("course-retry-import").hidden = !pending;
      $("course-open-created").hidden = !pending;
      $("course-check-created").hidden = !uncertain;
      for (const id of ["course-retry-import", "course-open-created", "course-check-created"]) $(id).disabled = state.mutation;
      $("course-retry-import").textContent = pending?.remaining.length ? "Thử lại thêm sinh viên" : "Tải lại học phần đã tạo";
      $("add-course-schedule").disabled = locked || $("course-schedule-rows").childElementCount >= 5;
    }
    function addSchedule() {
      if ($("course-schedule-rows").childElementCount >= 5) return;
      const row = document.createElement("div"); row.className = "schedule-row";
      const number = ++scheduleId;
      for (const [key, title, values] of [
        ["day", "Ngày học " + number, ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"]],
        ["start", "Tiết bắt đầu " + number, Array.from({ length: 15 }, (_, index) => String(index + 1))],
        ["end", "Tiết kết thúc " + number, Array.from({ length: 15 }, (_, index) => String(index + 1))],
      ]) {
        const label = document.createElement("label"); label.textContent = title;
        const select = document.createElement("select"); select.dataset.schedule = key;
        for (const value of values) select.add(new Option(key === "day" ? value : "Tiết " + value, value));
        select.onchange = () => { say("", "success"); renderSummary(); };
        label.append(select); row.append(label);
      }
      row.append(button("Bỏ lịch " + number, () => { row.remove(); renderSummary(); }));
      $("course-schedule-rows").append(row); renderSummary();
    }
    function reset() {
      pending = null; uncertain = false; warningKey = ""; selectedClasses = new Set(); selectedSubject = null; closeSuggestions();
    }
    const preferenceKey = () => "qr-attendance:create-period:" + (state.user?.id || state.user?._id || "lecturer");
    function rememberOffering() {
      const year = selectedYear(), term = $("offering-term").value;
      const validYear = /^20\d{2}$/.test(year) && Number(year) <= 2098;
      $("custom-year-preview").textContent = validYear ? year + "–" + (Number(year) + 1) : "";
      if (validYear && ["1", "2", "he"].includes(term)) {
        try { sessionStorage.setItem(preferenceKey(), year + ":" + term); } catch {}
      }
      clearFieldErrors(); say("", "success"); warningKey = ""; renderSummary();
    }
    function validateCatalog(data) {
      if (!Array.isArray(data.majors) || !data.majors.length || !Array.isArray(data.subjects) ||
        new Set(data.majors.map((item) => item.id)).size !== data.majors.length ||
        !data.majors.every((item) => typeof item.id === "string" && typeof item.name === "string" && item.name.trim()) ||
        new Set(data.subjects.map((item) => item.code)).size !== data.subjects.length ||
        !data.subjects.every((item) => typeof item.code === "string" && /^(?:\d{6}|\d{3}\.\d{2})$/.test(item.code) &&
          typeof item.name === "string" && item.name.trim() && Array.isArray(item.majorIds) &&
          item.majorIds.length && item.majorIds.every((id) => data.majors.some((major) => major.id === id)))) {
        throw new Error("Danh mục môn không hợp lệ.");
      }
      return data;
    }
    async function open() {
      if (state.mutation) return;
      if (pending || uncertain) { dialog.showModal(); syncControls(); return; }
      $("course-form").reset(); reset(); clearFieldErrors(); scheduleId = 0; suppressFocus = true;
      $("course-schedule-rows").replaceChildren();
      for (const details of dialog.querySelectorAll("details")) details.open = false;
      $("curriculum-filters").hidden = true;
      $("toggle-subject-filters").setAttribute("aria-expanded", "false");
      $("course-group").replaceChildren(...Array.from({ length: 6 }, (_, index) => new Option(String(index + 1).padStart(2, "0"), String(index + 1))), new Option("Nhóm khác…", "custom"));
      const current = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
      const years = [current - 1, current, current + 1];
      $("offering-year").replaceChildren(...years.map((year) => new Option(year + "–" + (year + 1), String(year))), new Option("Năm học khác…", "custom"));
      let preferred = "", preferredMajor = "cntt";
      try {
        preferred = sessionStorage.getItem(preferenceKey()) || "";
        preferredMajor = sessionStorage.getItem(preferenceKey() + ":major") || "cntt";
      } catch {}
      const [year, term] = preferred.split(":");
      const validYear = /^20\d{2}$/.test(year) && Number(year) <= 2098;
      $("offering-year").value = validYear ? (years.includes(Number(year)) ? year : "custom") : String(current);
      $("custom-year").value = validYear ? year : "";
      $("custom-year-label").hidden = $("offering-year").value !== "custom";
      $("offering-term").value = ["1", "2", "he"].includes(term) ? term : "";
      $("course-major").value = [...$("course-major").options].some((option) => option.value === preferredMajor) ? preferredMajor : "cntt";
      $("custom-year-preview").textContent = validYear ? year + "–" + (Number(year) + 1) : "";
      $("custom-group-label").hidden = true; $("custom-subject-fields").hidden = true; $("course-duplicate-warning").hidden = true;
      $("course-major-name").textContent = $("course-major").selectedOptions[0].textContent;
      $("course-major-search").value = ""; renderMajors();
      $("create-class-search-label").hidden = false;
      if (!state.classes.length) $("course-enrollment-later").checked = true;
      renderClasses(); say("", "success"); loading = true;
      renderSubjects(); renderSummary(); dialog.showModal(); $("course-scroll").scrollTop = 0;
      const generation = state.authEpoch;
      try {
        const loaded = validateCatalog(await api("/api/catalog"));
        if (generation !== state.authEpoch) return;
        catalog = loaded;
        $("course-major").replaceChildren(...catalog.majors.map((item) => new Option(item.name, item.id)), new Option("Tất cả ngành", "all"));
        $("course-major").value = [...$("course-major").options].some((option) => option.value === preferredMajor) ? preferredMajor : catalog.majors[0].id;
        $("course-major-name").textContent = $("course-major").selectedOptions[0].textContent;
        renderMajors();
      } catch (error) { if (generation === state.authEpoch) { catalog = null; say(error.message || "Không tải được danh mục môn."); } }
      finally {
        loading = false; suppressFocus = false;
        if (generation === state.authEpoch) { renderSubjects(); renderSummary(); }
      }
    }
    async function finishPending() {
      const job = pending;
      if (!job || job.authEpoch !== state.authEpoch) return;
      const failed = [];
      for (const id of [...job.remaining]) {
        try {
          const result = await api("/api/course-sections/" + job.id + "/students/import", "POST", { studentClassId: id });
          if (job.authEpoch !== state.authEpoch) return;
          job.remaining = job.remaining.filter((value) => value !== id);
          job.added += result.addedCount; job.skipped += result.skippedCount;
          if (!result.totalStudents) job.empty.push(job.classNames.get(id));
        } catch (error) {
          if (job.authEpoch !== state.authEpoch) return;
          failed.push(job.classNames.get(id) + ": " + error.message);
        }
      }
      if (failed.length) {
        say("Học phần đã tạo thành công. Còn " + job.remaining.length + " lớp chưa xác nhận thêm xong.\n" + failed.join("\n") + "\nBấm Thử lại thêm sinh viên; hệ thống sẽ dùng học phần này, không tạo lại.");
        return;
      }
      try { await taiDanhSachHocPhan(); }
      catch (error) { say("Học phần đã tạo và xử lý sinh viên xong nhưng chưa tải lại được danh sách. " + error.message); return; }
      if (job.authEpoch !== state.authEpoch) return;
      const text = job.totalClasses ? "Đã tạo học phần, thêm " + job.added + " sinh viên; bỏ qua " + job.skipped + " người đã có." : "Đã tạo học phần. Bạn có thể thêm sinh viên sau.";
      pending = null; dialog.close();
      go("/course/" + job.id + "/students", text + (job.empty.length ? " Lớp chưa có sinh viên đang hoạt động: " + job.empty.join(", ") + "." : ""));
    }
        async function submit() {
      if (state.mutation || pending || uncertain) return;

      let data;
      let ids;

      try {
        data = payload();
        ids = classIds();

        if (
          !$("course-enrollment-later").checked &&
          !ids.length
        ) {
          $("create-class-menu").open = true;
          throw invalid("course-enrollment-now", "Chọn ít nhất một lớp hoặc chọn Thêm sau.");

        }
      } catch (error) {
        clearFieldErrors(); showFieldError(error);
        return;
      }

      clearFieldErrors();
      const generation = state.authEpoch;

      await mutate("course-form-message", async () => {
        await taiDanhSachHocPhan();

        if (generation !== state.authEpoch) return;

        renderSummary();

        if (warningKey) {
          say(
            "Học phần này đã tồn tại. Hãy bấm Vào học phần đã có, hoặc chọn nhóm/học kỳ khác."
          );
          return;
        }

        let created;

        try {
          created = await api(
            "/api/course-sections",
            "POST",
            data
          );
        } catch (error) {
          if (generation !== state.authEpoch) return;

          if (error.status === 409) {
            // Có thể một tab khác vừa tạo học phần này.
            await taiDanhSachHocPhan().catch(() => {});

            if (generation !== state.authEpoch) return;

            renderSummary();
            say(error.message);
            return;
          }

          if (!error.status || error.status >= 500) {
            uncertain = true;

            say(
              "Chưa xác nhận được kết quả tạo học phần. " +
              "Hãy kiểm tra danh sách trước khi tạo lại để tránh trùng. " +
              error.message
            );
          } else {
            say(error.message);
          }

          return;
        }

        if (generation !== state.authEpoch) return;

        pending = {
          id: created.courseSection.id,
          remaining: [...ids],
          totalClasses: ids.length,
          added: 0,
          skipped: 0,
          empty: [],
          authEpoch: generation,

          classNames: new Map(
            classes().map((item) => [item.id, item.code])
          ),
        };

        await finishPending();
      });
    }
    $("curriculum-year").onchange = changeCurriculumFilter;
    $("curriculum-term").onchange = changeCurriculumFilter;
    $("subject-search").oninput = () => {
      selectedSubject = null; clearFieldErrors(); say("", "success"); renderSubjects(true); renderSummary();
    };
    $("subject-search").onfocus = () => {
      closeMajorMenu(); $("create-class-menu").open = false;
      if (!suppressFocus) renderSubjects(true);
    };
    $("subject-search").onclick = () => renderSubjects(true);
    $("subject-search").onblur = closeSuggestions;
    $("subject-search").onkeydown = (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if ($("subject-results").hidden) renderSubjects(true);
        else if (suggestions.length) {
          activeSuggestion = (activeSuggestion + (event.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length;
          highlightSuggestion();
        }
      } else if (event.key === "Enter" && !$("subject-results").hidden && suggestions[activeSuggestion]) {
        event.preventDefault(); chooseSubject(suggestions[activeSuggestion]);
      } else if (event.key === "Escape" && !$("subject-results").hidden) {
        event.preventDefault(); event.stopPropagation(); closeSuggestions();
      }
    };
    dialog.addEventListener("close", () => { closeSuggestions(); closeMajorMenu(); });
    $("course-major-menu").addEventListener("toggle", () => {
      const isOpen = $("course-major-menu").open;
      $("course-major-search").setAttribute("aria-expanded", String(isOpen));
      if (!isOpen) { $("course-major-search").removeAttribute("aria-activedescendant"); return; }
      if ($("course-fields").disabled) { closeMajorMenu(); return; }
      closeSuggestions(); $("create-class-menu").open = false;
      $("course-major-search").value = ""; renderMajors(); $("course-major-search").focus();
    });
    $("course-major-search").oninput = renderMajors;
    $("course-major-search").onkeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        if (majorSuggestions[activeMajor]) chooseMajor(majorSuggestions[activeMajor].value);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (majorSuggestions.length) {
          activeMajor = (activeMajor + (event.key === "ArrowDown" ? 1 : -1) + majorSuggestions.length) % majorSuggestions.length;
          highlightMajor();
        }
      } else if (event.key === "Escape") {
        event.preventDefault(); event.stopPropagation(); closeMajorMenu();
        $("course-major-menu").querySelector("summary").focus();
      }
    };
    $("create-class-menu").addEventListener("toggle", () => {
      if (!$("create-class-menu").open) return;
      if ($("course-fields").disabled) { $("create-class-menu").open = false; return; }
      closeSuggestions(); closeMajorMenu();
      $("create-class-search").value = ""; renderClasses(); $("create-class-search").focus();
    });
    $("create-class-search").onkeydown = (event) => {
      if (event.key === "Enter") {
        // Tìm kiếm không được vô tình gửi form tạo học phần.
        event.preventDefault();
        $("create-class-options").querySelector("input")?.focus();
      } else if (event.key === "Escape") {
        event.preventDefault(); event.stopPropagation(); $("create-class-menu").open = false;
        $("create-class-menu").querySelector("summary").focus();
      }
    };
    $("course-group").onchange = () => {
      $("custom-group-label").hidden = $("course-group").value !== "custom";
      clearFieldErrors(); warningKey = ""; say("", "success"); renderSummary();
    };
    $("offering-year").onchange = () => {
      $("custom-year-label").hidden = $("offering-year").value !== "custom";
      rememberOffering();
      if ($("offering-year").value === "custom") $("custom-year").focus();
    };
    $("custom-year").oninput = rememberOffering;
    $("offering-term").onchange = rememberOffering;
    $("course-major").onchange = () => {
      $("course-major-name").textContent = $("course-major").selectedOptions[0].textContent;
      if (!selectedSubject) $("subject-search").value = "";
      if (selectedSubject && selectedSubject !== "custom" && !matchesMajor(selectedSubject)) {
        selectedSubject = null; $("subject-search").value = "";
      }
      $("curriculum-year").value = "all"; $("curriculum-term").value = "all";
      $("curriculum-filters").hidden = true; $("toggle-subject-filters").setAttribute("aria-expanded", "false");
      try { sessionStorage.setItem(preferenceKey() + ":major", $("course-major").value); } catch {}
      clearFieldErrors(); say("", "success"); renderSubjects(); renderSummary();
    };
    $("toggle-subject-filters").onclick = () => {
      closeSuggestions();
      $("curriculum-filters").hidden = !$("curriculum-filters").hidden;
      $("toggle-subject-filters").setAttribute("aria-expanded", String(!$("curriculum-filters").hidden));
    };
    for (const id of ["custom-group", "custom-subject-name", "custom-subject-code"]) $(id).oninput = () => {
      warningKey = ""; say("", "success"); renderSummary();
    };
    $("add-course-schedule").onclick = addSchedule;
    $("create-class-search").oninput = renderClasses;
    for (const id of ["course-enrollment-now", "course-enrollment-later"]) $(id).onchange = () => {
      clearFieldErrors(); say("", "success"); warningKey = ""; renderSummary();
    };
    $("course-form").onsubmit = (event) => { event.preventDefault(); closeSuggestions(); void submit(); };
    $("course-retry-import").onclick = () => void mutate("course-form-message", finishPending);
    $("course-open-created").onclick = () => void mutate("course-form-message", async () => {
      const job = pending; if (!job) return;
      await taiDanhSachHocPhan(); if (job.authEpoch !== state.authEpoch) return;
      pending = null; dialog.close(); go("/course/" + job.id + "/students");
    });
    $("course-check-created").onclick = () => void mutate("course-form-message", async () => {
      await taiDanhSachHocPhan(); uncertain = false; dialog.close();
      go("/", "Đã tải danh sách. Hãy kiểm tra học phần vừa tạo trước khi tạo thêm.");
    });
    return { open, syncControls, reset };
  };
})();


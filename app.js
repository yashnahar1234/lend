(function() {
  const state = {
    people: [],
    transactions: []
  };

  let activeTab = 'dashboard';
  let settlementContext = null;

  function generateId(prefix) {
    return prefix + '_' + Math.random().toString(36).slice(2, 9);
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function formatCurrency(amount) {
    if (!isFinite(amount)) return '₹0';
    return '₹' + amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function getPerson(personId) {
    return state.people.find(p => p.id === personId) || null;
  }

  function computePersonStats(personId) {
    const txns = state.transactions.filter(t => t.personId === personId);
    let receivable = 0;
    let payable = 0;
    txns.forEach(t => {
      const remaining = t.remainingAmount ?? t.amount;
      if (remaining <= 0) return;
      if (t.type === 'lent') receivable += remaining;
      else payable += remaining;
    });
    return {
      receivable,
      payable,
      net: receivable - payable
    };
  }

  function computeDashboardStats() {
    let receivable = 0;
    let payable = 0;
    state.transactions.forEach(t => {
      const remaining = t.remainingAmount ?? t.amount;
      if (remaining <= 0) return;
      if (t.type === 'lent') receivable += remaining;
      else payable += remaining;
    });
    return {
      receivable,
      payable,
      net: receivable - payable
    };
  }

  function addPerson(name, note) {
    const person = {
      id: generateId('p'),
      name: name.trim(),
      note: note.trim(),
      createdAt: new Date().toISOString()
    };
    state.people.push(person);
    renderAll();
  }

  function addTransaction(data) {
    const txn = {
      id: generateId('t'),
      personId: data.personId,
      type: data.type,
      amount: data.amount,
      remainingAmount: data.amount,
      date: data.date,
      note: data.note || '',
      settlements: []
    };
    state.transactions.push(txn);
    renderAll();
  }

  function addSettlement(transactionId, amount, date, note) {
    const txn = state.transactions.find(t => t.id === transactionId);
    if (!txn) return;
    const remaining = txn.remainingAmount ?? txn.amount;
    const applied = Math.min(remaining, amount);
    txn.remainingAmount = +(remaining - applied).toFixed(2);
    txn.settlements.push({
      id: generateId('s'),
      amount: applied,
      date,
      note: note || ''
    });
    renderAll();
  }

  function settlementStatus(txn) {
    const remaining = txn.remainingAmount ?? txn.amount;
    if (remaining <= 0) return 'settled';
    if ((txn.settlements || []).length > 0) return 'partial';
    return 'pending';
  }

  function sortByDateDesc(a, b) {
    return (b.date || '').localeCompare(a.date || '');
  }

  function switchTab(id) {
    activeTab = id;
    document.querySelectorAll('.tab-button').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.tab === id);
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
      panel.classList.toggle('is-active', panel.id === 'tab-' + id);
    });
  }

  function renderPeopleOptions() {
    const selects = [document.getElementById('quick-person'), document.getElementById('txn-person')];
    selects.forEach(sel => {
      sel.innerHTML = '';
      if (state.people.length === 0) {
        sel.disabled = true;
        return;
      }
      sel.disabled = false;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Select person';
      placeholder.disabled = true;
      placeholder.selected = true;
      sel.appendChild(placeholder);
      state.people
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .forEach(p => {
          const opt = document.createElement('option');
          opt.value = p.id;
          opt.textContent = p.name;
          sel.appendChild(opt);
        });
    });

    const hintIds = ['quick-person-hint', 'txn-person-hint'];
    hintIds.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.style.display = state.people.length ? 'none' : 'block';
    });
  }

  function renderPeopleList() {
    const list = document.getElementById('people-list');
    list.innerHTML = '';
    const query = document.getElementById('people-search').value.trim().toLowerCase();
    const people = state.people
      .map(p => {
        const stats = computePersonStats(p.id);
        return { ...p, stats };
      })
      .filter(p => !query || p.name.toLowerCase().includes(query))
      .sort((a, b) => b.stats.net - a.stats.net || a.name.localeCompare(b.name));

    if (people.length === 0) {
      list.classList.add('is-empty');
      return;
    }
    list.classList.remove('is-empty');

    people.forEach(p => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'list-item list-item-button';
      item.dataset.personId = p.id;

      const avatar = document.createElement('div');
      avatar.className = 'person-avatar';
      avatar.textContent = p.name.slice(0, 1).toUpperCase();

      const main = document.createElement('div');
      main.className = 'person-main';
      const nameEl = document.createElement('p');
      nameEl.className = 'person-name';
      nameEl.textContent = p.name;
      const noteEl = document.createElement('p');
      noteEl.className = 'person-note';
      noteEl.textContent = p.note;
      main.appendChild(nameEl);
      if (p.note) main.appendChild(noteEl);

      const balance = document.createElement('div');
      balance.className = 'person-balance';
      const amountEl = document.createElement('p');
      amountEl.className = 'person-balance-amount';
      const labelEl = document.createElement('p');
      labelEl.className = 'person-balance-label';

      const net = p.stats.net;
      if (net > 0) {
        amountEl.textContent = formatCurrency(net);
        labelEl.textContent = 'Owes you';
      } else if (net < 0) {
        amountEl.textContent = formatCurrency(Math.abs(net));
        labelEl.textContent = 'You owe';
      } else {
        amountEl.textContent = 'All clear';
        labelEl.textContent = '';
      }

      balance.appendChild(amountEl);
      if (labelEl.textContent) balance.appendChild(labelEl);

      item.appendChild(avatar);
      item.appendChild(main);
      item.appendChild(balance);

      item.addEventListener('click', () => openPersonSheet(p.id));

      list.appendChild(item);
    });

    document.getElementById('people-count').textContent =
      people.length + (people.length === 1 ? ' person' : ' people');
  }

  function renderDashboard() {
    const stats = computeDashboardStats();
    document.getElementById('kpi-receivables').textContent = formatCurrency(stats.receivable);
    document.getElementById('kpi-payables').textContent = formatCurrency(stats.payable);
    document.getElementById('kpi-net').textContent = formatCurrency(Math.abs(stats.net));
    const label = document.getElementById('kpi-net-label');
    if (stats.net > 0) {
      label.textContent = 'Net you should receive';
    } else if (stats.net < 0) {
      label.textContent = 'Net you need to pay';
    } else {
      label.textContent = 'All settled';
    }

    const pendingList = document.getElementById('pending-list');
    pendingList.innerHTML = '';
    const pendingTxns = state.transactions
      .filter(t => (t.remainingAmount ?? t.amount) > 0)
      .slice()
      .sort(sortByDateDesc);
    if (pendingTxns.length === 0) {
      pendingList.classList.add('is-empty');
      return;
    }
    pendingList.classList.remove('is-empty');
    pendingTxns.forEach(txn => pendingList.appendChild(buildTxnListItem(txn, { showPerson: true })));
  }

  function renderTransactionList() {
    const list = document.getElementById('txn-list');
    list.innerHTML = '';
    const search = document.getElementById('txn-search').value.trim().toLowerCase();
    const filter = document.getElementById('txn-filter').value;

    let txns = state.transactions.slice().sort(sortByDateDesc);
    if (search) {
      txns = txns.filter(t => {
        const person = getPerson(t.personId);
        const name = person ? person.name.toLowerCase() : '';
        return name.includes(search) || (t.note || '').toLowerCase().includes(search);
      });
    }
    if (filter !== 'all') {
      txns = txns.filter(t => {
        const remaining = t.remainingAmount ?? t.amount;
        const status = settlementStatus(t);
        if (filter === 'receivable') return t.type === 'lent' && remaining > 0;
        if (filter === 'payable') return t.type === 'borrowed' && remaining > 0;
        if (filter === 'pending') return status !== 'settled';
        if (filter === 'settled') return status === 'settled';
        return true;
      });
    }

    if (txns.length === 0) {
      list.classList.add('is-empty');
      return;
    }
    list.classList.remove('is-empty');
    txns.forEach(txn => list.appendChild(buildTxnListItem(txn, { showPerson: true })));
  }

  function buildTxnListItem(txn, options) {
    const person = getPerson(txn.personId);
    const remaining = txn.remainingAmount ?? txn.amount;
    const status = settlementStatus(txn);

    const item = document.createElement('div');
    item.className = 'list-item';

    const main = document.createElement('div');
    main.className = 'txn-main';
    const title = document.createElement('p');
    title.className = 'txn-title';
    const who = person ? person.name : 'Unknown';
    title.textContent = txn.type === 'lent'
      ? `You lent to ${who}`
      : `You borrowed from ${who}`;
    const meta = document.createElement('div');
    meta.className = 'txn-meta';
    const dateText = txn.date || '';
    const parts = [];
    if (dateText) parts.push(dateText);
    const allSettledAmount = remaining <= 0 ? txn.amount : txn.amount - remaining;
    if (allSettledAmount > 0) {
      parts.push(`Settled ₹${allSettledAmount}`);
    }
    meta.textContent = parts.join(' · ');

    main.appendChild(title);
    main.appendChild(meta);
    if (txn.note) {
      const note = document.createElement('div');
      note.className = 'txn-note';
      note.textContent = txn.note;
      main.appendChild(note);
    }

    const amountBlock = document.createElement('div');
    amountBlock.className = 'txn-amount-block';
    const amountEl = document.createElement('p');
    amountEl.className = 'txn-amount';
    amountEl.textContent = remaining > 0 ? formatCurrency(remaining) : 'Settled';
    amountBlock.appendChild(amountEl);

    const tags = document.createElement('div');
    tags.className = 'txn-tags';
    const typeTag = document.createElement('span');
    typeTag.className = 'tag ' + (txn.type === 'lent' ? 'tag-lent' : 'tag-borrowed');
    typeTag.textContent = txn.type === 'lent' ? 'Receivable' : 'Payable';
    tags.appendChild(typeTag);
    const statusTag = document.createElement('span');
    statusTag.className = 'tag tag-status';
    statusTag.textContent = status.charAt(0).toUpperCase() + status.slice(1);
    tags.appendChild(statusTag);
    amountBlock.appendChild(tags);

    item.appendChild(main);
    item.appendChild(amountBlock);

    if (status !== 'settled') {
      const actions = document.createElement('div');
      actions.className = 'txn-actions';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-ghost';
      btn.textContent = remaining === txn.amount ? 'Settle' : 'Add settlement';
      btn.addEventListener('click', () => openSettlementModal(txn.id));
      actions.appendChild(btn);
      item.appendChild(actions);
    }

    if (options && options.showPerson && person) {
      const metaPerson = document.createElement('div');
      metaPerson.className = 'txn-note';
      metaPerson.textContent = person.name;
      main.appendChild(metaPerson);
    }

    return item;
  }

  function openPersonSheet(personId) {
    const sheet = document.getElementById('person-sheet');
    const person = getPerson(personId);
    if (!person) return;
    const stats = computePersonStats(personId);

    document.getElementById('sheet-name').textContent = person.name;
    const noteEl = document.getElementById('sheet-note');
    noteEl.textContent = person.note || '';

    document.getElementById('sheet-net').textContent = formatCurrency(Math.abs(stats.net));
    document.getElementById('sheet-receivable').textContent = formatCurrency(stats.receivable);
    document.getElementById('sheet-payable').textContent = formatCurrency(stats.payable);

    const badge = document.getElementById('sheet-badge');
    if (stats.net > 0) badge.textContent = 'They owe you';
    else if (stats.net < 0) badge.textContent = 'You owe them';
    else badge.textContent = 'All settled';

    const list = document.getElementById('sheet-txns');
    list.innerHTML = '';
    const txns = state.transactions
      .filter(t => t.personId === personId)
      .slice()
      .sort(sortByDateDesc);
    if (txns.length === 0) {
      list.classList.add('is-empty');
    } else {
      list.classList.remove('is-empty');
      txns.forEach(txn => list.appendChild(buildTxnListItem(txn, { showPerson: false })));
    }

    sheet.setAttribute('aria-hidden', 'false');
  }

  function closePersonSheet() {
    const sheet = document.getElementById('person-sheet');
    sheet.setAttribute('aria-hidden', 'true');
  }

  function openSettlementModal(txnId) {
    const modal = document.getElementById('settlement-modal');
    const txn = state.transactions.find(t => t.id === txnId);
    if (!txn) return;
    const person = getPerson(txn.personId);
    const remaining = txn.remainingAmount ?? txn.amount;

    settlementContext = { txnId };

    document.getElementById('settle-person').textContent = person ? person.name : '';
    document.getElementById('settle-base').textContent = (txn.type === 'lent' ? 'You lent ' : 'You borrowed ') + formatCurrency(txn.amount);
    document.getElementById('settle-remaining').textContent = 'Remaining: ' + formatCurrency(remaining);
    const amountInput = document.getElementById('settle-amount');
    amountInput.value = remaining.toFixed(2);
    amountInput.max = String(remaining.toFixed(2));
    document.getElementById('settle-amount-hint').textContent = 'Up to ' + formatCurrency(remaining) + ' can be settled.';
    document.getElementById('settle-date').value = todayISO();
    document.getElementById('settle-note').value = '';

    modal.setAttribute('aria-hidden', 'false');
  }

  function closeSettlementModal() {
    const modal = document.getElementById('settlement-modal');
    modal.setAttribute('aria-hidden', 'true');
    settlementContext = null;
  }

  function setupThemeToggle() {
    const toggle = document.querySelector('[data-theme-toggle]');
    const root = document.documentElement;
    let theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    root.setAttribute('data-theme', theme);
    if (!toggle) return;
    toggle.addEventListener('click', () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', theme);
    });
  }

  function renderAll() {
    renderPeopleOptions();
    renderPeopleList();
    renderDashboard();
    renderTransactionList();
  }

  function setupForms() {
    const personForm = document.getElementById('person-form');
    personForm.addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('person-name').value;
      const note = document.getElementById('person-note').value || '';
      if (!name.trim()) return;
      addPerson(name, note);
      personForm.reset();
      document.getElementById('person-name').focus();
    });

    const quickForm = document.getElementById('quick-transaction-form');
    quickForm.addEventListener('submit', e => {
      e.preventDefault();
      const personId = document.getElementById('quick-person').value;
      const type = document.getElementById('quick-type').value;
      const amount = parseFloat(document.getElementById('quick-amount').value);
      const date = document.getElementById('quick-date').value || todayISO();
      const note = document.getElementById('quick-note').value || '';
      if (!personId || !isFinite(amount) || amount <= 0) return;
      addTransaction({ personId, type, amount, date, note });
      quickForm.reset();
      document.getElementById('quick-date').value = todayISO();
    });

    const txnForm = document.getElementById('transaction-form');
    txnForm.addEventListener('submit', e => {
      e.preventDefault();
      const personId = document.getElementById('txn-person').value;
      const type = document.getElementById('txn-type').value;
      const amount = parseFloat(document.getElementById('txn-amount').value);
      const date = document.getElementById('txn-date').value || todayISO();
      const note = document.getElementById('txn-note').value || '';
      if (!personId || !isFinite(amount) || amount <= 0) return;
      addTransaction({ personId, type, amount, date, note });
      txnForm.reset();
      document.getElementById('txn-date').value = todayISO();
    });

    document.getElementById('settlement-form').addEventListener('submit', e => {
      e.preventDefault();
      if (!settlementContext) return;
      const amount = parseFloat(document.getElementById('settle-amount').value);
      const date = document.getElementById('settle-date').value || todayISO();
      const note = document.getElementById('settle-note').value || '';
      if (!isFinite(amount) || amount <= 0) return;
      addSettlement(settlementContext.txnId, amount, date, note);
      closeSettlementModal();
    });
  }

  function setupTabBar() {
    document.querySelectorAll('.tab-button').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
  }

  function setupSegments() {
    function bindSegmentGroup(groupEl, hiddenInputId) {
      const input = document.getElementById(hiddenInputId);
      groupEl.querySelectorAll('.segment').forEach(seg => {
        seg.addEventListener('click', () => {
          groupEl.querySelectorAll('.segment').forEach(b => b.classList.remove('is-selected'));
          seg.classList.add('is-selected');
          input.value = seg.dataset.type;
        });
      });
    }
    bindSegmentGroup(document.querySelector('#quick-transaction-form .segmented'), 'quick-type');
    bindSegmentGroup(document.getElementById('txn-type-group'), 'txn-type');
  }

  function setupSearches() {
    document.getElementById('people-search').addEventListener('input', renderPeopleList);
    document.getElementById('txn-search').addEventListener('input', renderTransactionList);
    document.getElementById('txn-filter').addEventListener('change', renderTransactionList);
  }

  function setupSheetsAndModals() {
    document.querySelectorAll('[data-close-sheet]').forEach(el => {
      el.addEventListener('click', closePersonSheet);
    });
    document.querySelectorAll('[data-close-modal]').forEach(el => {
      el.addEventListener('click', closeSettlementModal);
    });
  }

  function initDates() {
    const today = todayISO();
    document.getElementById('quick-date').value = today;
    document.getElementById('txn-date').value = today;
  }

  document.addEventListener('DOMContentLoaded', () => {
    setupThemeToggle();
    setupTabBar();
    setupForms();
    setupSegments();
    setupSearches();
    setupSheetsAndModals();
    initDates();
    renderAll();
  });
})();

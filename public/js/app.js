// E-Invoice Frontend Application
const API_BASE = '/api/invoices';

let currentInvoiceId = null;
let currentPage = 1;
let currentFilters = {};
let filterTimeout = null;

// ============================
// Utility Functions
// ============================

function debounce(func, delay) {
    return function(...args) {
        clearTimeout(filterTimeout);
        filterTimeout = setTimeout(() => func.apply(this, args), delay);
    };
}

function showLoading() {
    document.getElementById('loadingOverlay').style.display = 'flex';
}

function hideLoading() {
    document.getElementById('loadingOverlay').style.display = 'none';
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const id = 'toast-' + Date.now();

    const bgClass = {
        'success': 'bg-success',
        'error': 'bg-danger',
        'warning': 'bg-warning',
        'info': 'bg-info'
    }[type] || 'bg-primary';

    const iconPath = {
        'success': '<path d="M20 6 9 17l-5-5"/><circle cx="12" cy="12" r="10"/>',
        'error': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
        'warning': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'
    }[type] || '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>';

    const html = `
        <div id="${id}" class="toast show" role="alert">
            <div class="toast-header ${bgClass} text-white">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-2">
                    ${iconPath}
                </svg>
                <strong class="me-auto">${type === 'success' ? 'Thành công' : type === 'error' ? 'Lỗi' : 'Thông báo'}</strong>
                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="toast"></button>
            </div>
            <div class="toast-body">
                ${message}
            </div>
        </div>
    `;

    container.insertAdjacentHTML('beforeend', html);

    setTimeout(() => {
        const toast = document.getElementById(id);
        if (toast) toast.remove();
    }, 5000);
}

function formatCurrency(amount) {
    if (!amount) return '0';
    return new Intl.NumberFormat('vi-VN').format(amount);
}

function formatCurrencyShort(amount) {
    if (!amount) return '0';
    if (amount >= 1000000000) {
        return (amount / 1000000000).toFixed(1) + 'B';
    }
    if (amount >= 1000000) {
        return (amount / 1000000).toFixed(1) + 'M';
    }
    if (amount >= 1000) {
        return (amount / 1000).toFixed(1) + 'K';
    }
    return formatCurrency(amount);
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
}

function showSection(section) {
    const sections = ['dashboard', 'upload', 'search'];
    sections.forEach(s => {
        const el = document.getElementById(s + 'Section');
        if (el) el.style.display = s === section ? 'block' : 'none';
    });

    if (section === 'dashboard') {
        loadDashboard();
    }
}

// ============================
// Dashboard Functions
// ============================

async function loadDashboard() {
    try {
        // Load recent invoices
        const recentResponse = await fetch(`${API_BASE}/search?limit=50`);
        const recentData = await recentResponse.json();

        if (recentData.success) {
            renderInvoiceTable('recentInvoicesTable', recentData.data);
            updateStats(recentData.data, recentData.pagination);
        }

    } catch (error) {
        console.error('Load dashboard error:', error);
    }
}

function updateStats(invoices, pagination) {
    // Update total invoices count
    const totalInvoices = pagination?.total || invoices.length;
    document.getElementById('totalInvoices').textContent = totalInvoices;
    document.getElementById('invoiceCount').textContent = `${totalInvoices} hóa đơn`;

    // Calculate this month invoices
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();
    const thisMonthInvoices = invoices.filter(inv => {
        const invDate = new Date(inv.issue_date);
        return invDate.getMonth() === thisMonth && invDate.getFullYear() === thisYear;
    }).length;
    document.getElementById('thisMonthInvoices').textContent = thisMonthInvoices;

    // Calculate total amount
    const totalAmount = invoices.reduce((sum, inv) => sum + (parseFloat(inv.total_amount) || 0), 0);
    document.getElementById('totalAmount').textContent = formatCurrency(totalAmount);
}

function renderInvoiceTable(tableId, invoices) {
    const tbody = document.getElementById(tableId);

    if (!invoices || invoices.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    <div class="empty-content">
                        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14 2 14 8 20 8"></polyline>
                            <line x1="16" y1="13" x2="8" y2="13"></line>
                            <line x1="16" y1="17" x2="8" y2="17"></line>
                        </svg>
                        <p class="empty-title">Không có hóa đơn nào</p>
                        <p class="empty-text">Nhấn nút Upload để thêm hóa đơn mới</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = invoices.map(inv => `
        <tr onclick="viewInvoice('${inv.id}')" style="cursor: pointer;">
            <td>
                <span class="invoice-badge">${inv.invoice_template || ''}</span>
                <span class="invoice-number">${inv.invoice_number || ''}</span>
            </td>
            <td>${formatDate(inv.issue_date)}</td>
            <td>
                <div class="seller-info">
                    <div class="company-name" title="${inv.seller_name || ''}">${inv.seller_name || '-'}</div>
                    <div class="tax-code">${inv.seller_tax_code || ''}</div>
                </div>
            </td>
            <td>
                <div class="buyer-info">
                    <div class="company-name" title="${inv.buyer_name || ''}">${inv.buyer_name || '-'}</div>
                    <div class="tax-code">${inv.buyer_tax_code || ''}</div>
                </div>
            </td>
            <td class="text-end">
                <div class="amount">${formatCurrency(inv.total_amount)}</div>
                <div class="currency">${inv.currency || 'VND'}</div>
            </td>
            <td class="text-center">
                <button class="btn-view" onclick="event.stopPropagation(); viewPdfById('${inv.id}')" title="Xem PDF" aria-label="Xem PDF">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                        <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                </button>
            </td>
        </tr>
    `).join('');
}

// ============================
// Upload Functions
// ============================

function setupUploadZones() {
    const xmlDropZone = document.getElementById('xmlDropZone');
    const pdfDropZone = document.getElementById('pdfDropZone');
    const xmlInput = document.getElementById('xmlFile');
    const pdfInput = document.getElementById('pdfFile');

    // Setup drag and drop for XML
    setupDropZone(xmlDropZone, xmlInput, 'xmlFileName', '.xml');

    // Setup drag and drop for PDF
    setupDropZone(pdfDropZone, pdfInput, 'pdfFileName', '.pdf');

    // File input change handlers
    xmlInput.addEventListener('change', () => updateFileName(xmlInput, 'xmlFileName'));
    pdfInput.addEventListener('change', () => updateFileName(pdfInput, 'pdfFileName'));
}

function setupDropZone(zone, input, labelId, accept) {
    // Don't add click handler - input is now overlaying the zone
    // and will handle clicks directly

    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
    });

    zone.addEventListener('dragleave', () => {
        zone.classList.remove('dragover');
    });

    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            // Filter valid files
            const validFiles = Array.from(files).filter(file => 
                file.name.toLowerCase().endsWith(accept)
            );
            
            if (validFiles.length === 0) {
                showToast(`Vui lòng chọn file ${accept.toUpperCase()}`, 'error');
                return;
            }
            
            if (validFiles.length > 10) {
                showToast(`Tối đa 10 file ${accept.toUpperCase()}`, 'error');
                return;
            }
            
            // Create a new DataTransfer to set multiple files
            const dt = new DataTransfer();
            validFiles.forEach(file => dt.items.add(file));
            input.files = dt.files;
            updateFileName(input, labelId);
        }
    });
}

function updateFileName(input, labelId) {
    const label = document.getElementById(labelId);
    const fileCount = input.files.length;
    
    if (fileCount > 0) {
        if (fileCount === 1) {
            label.textContent = input.files[0].name;
        } else {
            label.textContent = `Đã chọn ${fileCount} file`;
        }
        label.classList.remove('text-muted');
        label.classList.add('selected');
    } else {
        label.textContent = 'Chưa chọn file';
        label.classList.add('text-muted');
        label.classList.remove('selected');
    }
}

function cancelUpload() {
    // Reset form and file selections
    document.getElementById('uploadForm').reset();
    document.getElementById('xmlFileName').textContent = 'Chưa chọn file';
    document.getElementById('pdfFileName').textContent = 'Chưa chọn file';
    document.getElementById('xmlFileName').classList.add('text-muted');
    document.getElementById('xmlFileName').classList.remove('selected');
    document.getElementById('pdfFileName').classList.add('text-muted');
    document.getElementById('pdfFileName').classList.remove('selected');

    // Go back to dashboard
    showSection('dashboard');
    showToast('Đã hủy upload', 'info');
}

async function handleUpload(e) {
    e.preventDefault();

    const xmlFiles = document.getElementById('xmlFile').files;
    const pdfFiles = document.getElementById('pdfFile').files;

    if (!xmlFiles.length || !pdfFiles.length) {
        showToast('Vui lòng chọn cả file XML và PDF', 'error');
        return;
    }

    if (xmlFiles.length !== pdfFiles.length) {
        showToast(`Số lượng file XML (${xmlFiles.length}) và PDF (${pdfFiles.length}) không khớp`, 'error');
        return;
    }

    if (xmlFiles.length > 10) {
        showToast('Tối đa 10 hóa đơn mỗi lần upload', 'error');
        return;
    }

    showLoading();

    try {
        const formData = new FormData();
        
        // Add all files to formData
        for (let i = 0; i < xmlFiles.length; i++) {
            formData.append('xml', xmlFiles[i]);
            formData.append('pdf', pdfFiles[i]);
        }

        const response = await fetch(`${API_BASE}/upload`, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            const count = data.data.length || 1;
            if (count === 1) {
                const inv = data.data[0] || data.data;
                showToast(`Upload thành công: ${inv.invoice_template}-${inv.invoice_number}`);
            } else {
                showToast(`Upload thành công ${count} hóa đơn`);
            }
            document.getElementById('uploadForm').reset();
            document.getElementById('xmlFileName').textContent = 'Chưa chọn file';
            document.getElementById('pdfFileName').textContent = 'Chưa chọn file';
            document.getElementById('xmlFileName').classList.add('text-muted');
            document.getElementById('xmlFileName').classList.remove('selected');
            document.getElementById('pdfFileName').classList.add('text-muted');
            document.getElementById('pdfFileName').classList.remove('selected');
            showSection('dashboard');
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('Upload error:', error);
        showToast('Lỗi khi upload hóa đơn', 'error');
    } finally {
        hideLoading();
    }
}

// ============================
// Search Functions
// ============================

async function handleSearch(e) {
    if (e) e.preventDefault();

    currentFilters = {
        invoice_number: document.getElementById('filterInvoiceNumber').value,
        invoice_template: document.getElementById('filterInvoiceTemplate').value,
        seller_tax_code: document.getElementById('filterSellerTaxCode').value,
        buyer_tax_code: document.getElementById('filterBuyerTaxCode').value,
        seller_name: document.getElementById('filterSellerName').value,
        buyer_name: document.getElementById('filterBuyerName').value,
        from_date: document.getElementById('filterFromDate').value,
        to_date: document.getElementById('filterToDate').value
    };

    currentPage = 1;
    await searchInvoices();
}

async function searchInvoices() {
    showLoading();

    try {
        const params = new URLSearchParams();
        Object.entries(currentFilters).forEach(([key, value]) => {
            if (value) params.append(key, value);
        });
        params.append('page', currentPage);
        params.append('limit', 20);

        const response = await fetch(`${API_BASE}/search?${params}`);
        const data = await response.json();

        if (data.success) {
            renderInvoiceTable('searchResultsTable', data.data);
            renderPagination(data.pagination);
            document.getElementById('searchResultCount').textContent = `${data.pagination.total} hóa đơn`;
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('Search error:', error);
        showToast('Lỗi khi tìm kiếm', 'error');
    } finally {
        hideLoading();
    }
}

function renderPagination(pagination) {
    const container = document.getElementById('pagination');
    if (!container) return;

    if (pagination.totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    let html = '';

    // Previous button
    html += `
        <li class="page-item ${pagination.page === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${pagination.page - 1})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m15 18-6-6 6-6"/>
                </svg>
            </a>
        </li>
    `;

    // Page numbers
    const startPage = Math.max(1, pagination.page - 2);
    const endPage = Math.min(pagination.totalPages, pagination.page + 2);

    for (let i = startPage; i <= endPage; i++) {
        html += `
            <li class="page-item ${i === pagination.page ? 'active' : ''}">
                <a class="page-link" href="#" onclick="goToPage(${i})">${i}</a>
            </li>
        `;
    }

    // Next button
    html += `
        <li class="page-item ${pagination.page === pagination.totalPages ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${pagination.page + 1})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m9 18 6-6-6-6"/>
                </svg>
            </a>
        </li>
    `;

    container.innerHTML = html;
}

function goToPage(page) {
    currentPage = page;
    searchInvoices();
}

function resetSearch() {
    const searchForm = document.getElementById('searchForm');
    if (searchForm) searchForm.reset();
    currentFilters = {};
    currentPage = 1;
    const searchResultsTable = document.getElementById('searchResultsTable');
    if (searchResultsTable) {
        searchResultsTable.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    <div class="empty-content">
                        <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                            <circle cx="11" cy="11" r="8"></circle>
                            <path d="m21 21-4.35-4.35"></path>
                        </svg>
                        <p class="empty-title">Nhập điều kiện tìm kiếm</p>
                        <p class="empty-text">Nhập điều kiện và nhấn Tìm kiếm</p>
                    </div>
                </td>
            </tr>
        `;
    }
    const pagination = document.getElementById('pagination');
    if (pagination) pagination.innerHTML = '';
    const searchResultCount = document.getElementById('searchResultCount');
    if (searchResultCount) searchResultCount.textContent = '0 hóa đơn';
}

function resetFilter() {
    document.getElementById('filterForm').reset();
    if (issueDatePicker) issueDatePicker.clear();
    currentFilters = {};
    currentPage = 1;
    loadDashboard();
}

const debouncedFilter = debounce(handleFilter, 300);

function getFilterDateValue(picker) {
    if (picker && picker.selectedDates && picker.selectedDates.length > 0) {
        const date = picker.selectedDates[0];
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
    return '';
}

async function handleFilter() {
    currentFilters = {
        invoice_number: document.getElementById('filterInvoiceNumber').value,
        invoice_template: document.getElementById('filterInvoiceTemplate').value,
        seller_tax_code: document.getElementById('filterSellerTaxCode').value,
        issue_date: getFilterDateValue(issueDatePicker)
    };

    // Check if all filters are empty
    const hasFilters = Object.values(currentFilters).some(v => v);
    if (!hasFilters) {
        loadDashboard();
        return;
    }

    try {
        const params = new URLSearchParams();
        Object.entries(currentFilters).forEach(([key, value]) => {
            if (value) params.append(key, value);
        });
        params.append('limit', 50);

        const response = await fetch(`${API_BASE}/search?${params}`);
        const data = await response.json();

        if (data.success) {
            renderInvoiceTable('recentInvoicesTable', data.data);
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('Filter error:', error);
        showToast('Lỗi khi lọc dữ liệu', 'error');
    }
}

// ============================
// Invoice Detail Functions
// ============================

async function viewInvoice(id) {
    showLoading();
    currentInvoiceId = id;

    try {
        const response = await fetch(`${API_BASE}/${id}`);
        const data = await response.json();

        if (data.success) {
            renderInvoiceDetail(data.data);
            const modal = new bootstrap.Modal(document.getElementById('invoiceDetailModal'));
            modal.show();
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('View invoice error:', error);
        showToast('Lỗi khi tải thông tin hóa đơn', 'error');
    } finally {
        hideLoading();
    }
}

function renderInvoiceDetail(invoice) {
    const content = document.getElementById('invoiceDetailContent');

    const itemsHtml = invoice.items.map(item => `
        <tr>
            <td>${item.line_number}</td>
            <td>
                <strong>${item.item_name || '-'}</strong>
                <br><small class="text-muted">${item.item_code || ''}</small>
            </td>
            <td>${item.unit || '-'}</td>
            <td class="text-end">${formatCurrency(item.quantity)}</td>
            <td class="text-end">${formatCurrency(item.unit_price)}</td>
            <td class="text-end">${item.vat_rate || '-'}</td>
            <td class="text-end">${formatCurrency(item.subtotal)}</td>
        </tr>
    `).join('');

    content.innerHTML = `
        <div class="invoice-detail-header">
            <div class="row">
                <div class="col-md-6">
                    <h4 class="mb-3">
                        <span class="invoice-badge" style="font-size: 0.9rem; padding: 6px 12px;">${invoice.invoice_template || ''}</span>
                        <span class="ms-2" style="font-weight: 700;">${invoice.invoice_number || ''}</span>
                    </h4>
                    <p class="mb-1"><strong>Ngày lập:</strong> ${formatDate(invoice.issue_date)}</p>
                    <p class="mb-1"><strong>Hình thức thanh toán:</strong> ${invoice.payment_method || '-'}</p>
                    <p class="mb-0"><strong>Loại hóa đơn:</strong> ${invoice.invoice_name || '-'}</p>
                </div>
                <div class="col-md-6 text-md-end">
                    <h3 class="text-primary mb-1">${formatCurrency(invoice.total_amount)} ${invoice.currency || 'VND'}</h3>
                    <p class="text-muted">${invoice.total_amount_words || ''}</p>
                </div>
            </div>
        </div>
        
        <div class="row mb-4">
            <div class="col-md-6">
                <div class="card h-100">
                    <div class="card-header bg-light">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-2" style="vertical-align: -3px;">
                            <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"></path>
                            <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"></path>
                            <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"></path>
                        </svg>
                        Bên bán
                    </div>
                    <div class="card-body">
                        <h6 class="fw-bold">${invoice.seller_name || '-'}</h6>
                        <p class="mb-1"><strong>MST:</strong> ${invoice.seller_tax_code || '-'}</p>
                        <p class="mb-1"><strong>Địa chỉ:</strong> ${invoice.seller_address || '-'}</p>
                        <p class="mb-1"><strong>Điện thoại:</strong> ${invoice.seller_phone || '-'}</p>
                        <p class="mb-0"><strong>Email:</strong> ${invoice.seller_email || '-'}</p>
                    </div>
                </div>
            </div>
            <div class="col-md-6">
                <div class="card h-100">
                    <div class="card-header bg-light">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-2" style="vertical-align: -3px;">
                            <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                            <circle cx="12" cy="7" r="4"></circle>
                        </svg>
                        Bên mua
                    </div>
                    <div class="card-body">
                        <h6 class="fw-bold">${invoice.buyer_name || '-'}</h6>
                        <p class="mb-1"><strong>MST:</strong> ${invoice.buyer_tax_code || '-'}</p>
                        <p class="mb-1"><strong>Địa chỉ:</strong> ${invoice.buyer_address || '-'}</p>
                        <p class="mb-1"><strong>Mã KH:</strong> ${invoice.buyer_code || '-'}</p>
                        <p class="mb-0"><strong>Email:</strong> ${invoice.buyer_email || '-'}</p>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="card mb-4">
            <div class="card-header bg-light">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-2" style="vertical-align: -3px;">
                    <line x1="8" y1="6" x2="21" y2="6"></line>
                    <line x1="8" y1="12" x2="21" y2="12"></line>
                    <line x1="8" y1="18" x2="21" y2="18"></line>
                    <line x1="3" y1="6" x2="3.01" y2="6"></line>
                    <line x1="3" y1="12" x2="3.01" y2="12"></line>
                    <line x1="3" y1="18" x2="3.01" y2="18"></line>
                </svg>
                Chi tiết hàng hóa/dịch vụ
            </div>
            <div class="card-body p-0">
                <div class="table-responsive">
                    <table class="table table-sm mb-0 invoice-items-table">
                        <thead>
                            <tr>
                                <th style="width: 50px">STT</th>
                                <th>Tên hàng hóa/dịch vụ</th>
                                <th>ĐVT</th>
                                <th class="text-end">Số lượng</th>
                                <th class="text-end">Đơn giá</th>
                                <th class="text-end">Thuế suất</th>
                                <th class="text-end">Thành tiền</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${itemsHtml}
                        </tbody>
                        <tfoot class="table-light">
                            <tr>
                                <td colspan="6" class="text-end"><strong>Tổng tiền chưa thuế:</strong></td>
                                <td class="text-end"><strong>${formatCurrency(invoice.total_before_tax)}</strong></td>
                            </tr>
                            <tr>
                                <td colspan="6" class="text-end"><strong>Tổng thuế GTGT:</strong></td>
                                <td class="text-end"><strong>${formatCurrency(invoice.total_tax)}</strong></td>
                            </tr>
                            <tr>
                                <td colspan="6" class="text-end"><strong>Chiết khấu:</strong></td>
                                <td class="text-end"><strong>${formatCurrency(invoice.total_discount)}</strong></td>
                            </tr>
                            <tr class="table-primary">
                                <td colspan="6" class="text-end"><strong>Tổng thanh toán:</strong></td>
                                <td class="text-end"><strong class="fs-5">${formatCurrency(invoice.total_amount)} ${invoice.currency || 'VND'}</strong></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
        
        <div class="row">
            <div class="col-md-6">
                <small class="text-muted">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-1" style="vertical-align: -2px;">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    Upload lúc: ${new Date(invoice.created_at).toLocaleString('vi-VN')}
                </small>
            </div>
            <div class="col-md-6 text-md-end">
                <small class="text-muted">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="me-1" style="vertical-align: -2px;">
                        <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
                        <line x1="8" y1="21" x2="16" y2="21"></line>
                        <line x1="12" y1="17" x2="12" y2="21"></line>
                    </svg>
                    IP: ${invoice.created_by_ip || '-'}
                </small>
            </div>
        </div>
    `;
}

async function downloadPdf() {
    if (!currentInvoiceId) return;
    window.open(`${API_BASE}/${currentInvoiceId}/pdf`, '_blank');
}

async function downloadXml() {
    if (!currentInvoiceId) return;
    window.open(`${API_BASE}/${currentInvoiceId}/xml`, '_blank');
}

function downloadPdfById(id) {
    window.open(`${API_BASE}/${id}/pdf`, '_blank');
}

function viewPdfById(id) {
    window.open(`${API_BASE}/${id}/pdf?inline=true`, '_blank');
}

// ============================
// Delete Functions
// ============================

function showDeleteConfirm() {
    bootstrap.Modal.getInstance(document.getElementById('invoiceDetailModal')).hide();
    document.getElementById('deletePassword').value = '';
    const modal = new bootstrap.Modal(document.getElementById('deleteConfirmModal'));
    modal.show();
}

async function confirmDelete() {
    const password = document.getElementById('deletePassword').value;

    if (!password) {
        showToast('Vui lòng nhập mật khẩu', 'error');
        return;
    }

    showLoading();

    try {
        const response = await fetch(`${API_BASE}/${currentInvoiceId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password })
        });

        const data = await response.json();

        if (data.success) {
            showToast('Xóa hóa đơn thành công');
            bootstrap.Modal.getInstance(document.getElementById('deleteConfirmModal')).hide();
            loadDashboard();
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('Delete error:', error);
        showToast('Lỗi khi xóa hóa đơn', 'error');
    } finally {
        hideLoading();
    }
}

// ============================
// Update Files Functions
// ============================

function showUpdateModal() {
    bootstrap.Modal.getInstance(document.getElementById('invoiceDetailModal')).hide();
    document.getElementById('updateFilesForm').reset();
    const modal = new bootstrap.Modal(document.getElementById('updateFilesModal'));
    modal.show();
}

async function submitUpdateFiles() {
    const xmlFile = document.getElementById('updateXmlFile').files[0];
    const pdfFile = document.getElementById('updatePdfFile').files[0];
    const userName = document.getElementById('updateUserName').value;

    if (!xmlFile && !pdfFile) {
        showToast('Vui lòng chọn ít nhất một file để cập nhật', 'error');
        return;
    }

    showLoading();

    try {
        const formData = new FormData();
        if (xmlFile) formData.append('xml', xmlFile);
        if (pdfFile) formData.append('pdf', pdfFile);
        formData.append('userName', userName);

        const response = await fetch(`${API_BASE}/${currentInvoiceId}/files`, {
            method: 'PUT',
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            showToast('Cập nhật file thành công');
            bootstrap.Modal.getInstance(document.getElementById('updateFilesModal')).hide();
            viewInvoice(currentInvoiceId);
        } else {
            showToast(data.message, 'error');
        }

    } catch (error) {
        console.error('Update error:', error);
        showToast('Lỗi khi cập nhật file', 'error');
    } finally {
        hideLoading();
    }
}

// ============================
// Datepicker Setup
// ============================

let issueDatePicker = null;

function setupDatePickers() {
    const commonConfig = {
        locale: 'vn',
        dateFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true
    };

    issueDatePicker = flatpickr('#filterIssueDate', {
        ...commonConfig,
        placeholder: 'Ngày lập',
        onChange: function(selectedDates, dateStr) {
            handleFilter();
        }
    });
}

// ============================
// Initialize
// ============================

document.addEventListener('DOMContentLoaded', () => {
    setupUploadZones();
    setupDatePickers();

    document.getElementById('uploadForm').addEventListener('submit', handleUpload);
    
    // Auto-filter on input change (with debounce for text inputs)
    const filterInputs = ['filterInvoiceNumber', 'filterInvoiceTemplate', 'filterSellerTaxCode'];
    filterInputs.forEach(id => {
        document.getElementById(id).addEventListener('input', debouncedFilter);
    });

    // Load dashboard on startup
    loadDashboard();
});

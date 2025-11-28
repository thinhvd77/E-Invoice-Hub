// E-Invoice Frontend Application
const API_BASE = '/api/invoices';

let currentInvoiceId = null;
let currentPage = 1;
let currentFilters = {};

// ============================
// Utility Functions
// ============================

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

    const html = `
        <div id="${id}" class="toast show" role="alert">
            <div class="toast-header ${bgClass} text-white">
                <i class="bi bi-${type === 'success' ? 'check-circle' : type === 'error' ? 'x-circle' : 'info-circle'} me-2"></i>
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
        document.getElementById(s + 'Section').style.display = s === section ? 'block' : 'none';
    });

    // Update nav active state
    document.querySelectorAll('.navbar-nav .nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.textContent.toLowerCase().includes(section === 'dashboard' ? 'tổng quan' : section)) {
            link.classList.add('active');
        }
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
        // Load statistics
        const statsResponse = await fetch(`${API_BASE}/stats`);
        const statsData = await statsResponse.json();

        if (statsData.success) {
            document.getElementById('statsTotalInvoices').textContent = formatCurrency(statsData.data.total_invoices);
            document.getElementById('statsTotalAmount').textContent = formatCurrency(statsData.data.total_amount);
            document.getElementById('statsTotalSellers').textContent = formatCurrency(statsData.data.total_sellers);
            document.getElementById('statsTotalBuyers').textContent = formatCurrency(statsData.data.total_buyers);
        }

        // Load recent invoices
        const recentResponse = await fetch(`${API_BASE}/search?limit=10`);
        const recentData = await recentResponse.json();

        if (recentData.success && recentData.data.length > 0) {
            renderInvoiceTable('recentInvoicesTable', recentData.data);
        }

    } catch (error) {
        console.error('Load dashboard error:', error);
    }
}

function renderInvoiceTable(tableId, invoices) {
    const tbody = document.getElementById(tableId);

    if (!invoices || invoices.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center py-4 text-muted">
                    <i class="bi bi-inbox fs-1 d-block mb-2"></i>
                    Không có hóa đơn nào
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = invoices.map(inv => `
        <tr onclick="viewInvoice('${inv.id}')" style="cursor: pointer;">
            <td>
                <span class="badge bg-primary">${inv.invoice_template || ''}</span>
                <strong class="ms-1">${inv.invoice_number || ''}</strong>
            </td>
            <td>${formatDate(inv.issue_date)}</td>
            <td>
                <div class="text-truncate" style="max-width: 200px;" title="${inv.seller_name || ''}">
                    ${inv.seller_name || '-'}
                </div>
                <small class="text-muted">${inv.seller_tax_code || ''}</small>
            </td>
            <td>
                <div class="text-truncate" style="max-width: 200px;" title="${inv.buyer_name || ''}">
                    ${inv.buyer_name || '-'}
                </div>
                <small class="text-muted">${inv.buyer_tax_code || ''}</small>
            </td>
            <td class="text-end">
                <strong>${formatCurrency(inv.total_amount)}</strong>
                <small class="text-muted d-block">${inv.currency || 'VND'}</small>
            </td>
            <td class="text-center">
                <button class="btn btn-sm btn-outline-primary" onclick="event.stopPropagation(); downloadPdfById('${inv.id}')" title="Tải PDF">
                    <i class="bi bi-file-pdf"></i>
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
            const file = files[0];
            if (file.name.toLowerCase().endsWith(accept)) {
                input.files = files;
                updateFileName(input, labelId);
            } else {
                showToast(`Vui lòng chọn file ${accept.toUpperCase()}`, 'error');
            }
        }
    });
}

function updateFileName(input, labelId) {
    const label = document.getElementById(labelId);
    if (input.files.length > 0) {
        label.textContent = input.files[0].name;
        label.classList.remove('text-muted');
        label.classList.add('text-success', 'fw-bold');
    } else {
        label.textContent = 'Chưa chọn file';
        label.classList.add('text-muted');
        label.classList.remove('text-success', 'fw-bold');
    }
}

function cancelUpload() {
    // Reset form and file selections
    document.getElementById('uploadForm').reset();
    document.getElementById('xmlFileName').textContent = 'Chưa chọn file';
    document.getElementById('pdfFileName').textContent = 'Chưa chọn file';
    document.getElementById('xmlFileName').classList.add('text-muted');
    document.getElementById('xmlFileName').classList.remove('text-success', 'fw-bold');
    document.getElementById('pdfFileName').classList.add('text-muted');
    document.getElementById('pdfFileName').classList.remove('text-success', 'fw-bold');

    // Go back to dashboard
    showSection('dashboard');
    showToast('Đã hủy upload', 'info');
}

async function handleUpload(e) {
    e.preventDefault();

    const xmlFile = document.getElementById('xmlFile').files[0];
    const pdfFile = document.getElementById('pdfFile').files[0];
    const userName = document.getElementById('uploaderName').value;

    if (!xmlFile || !pdfFile) {
        showToast('Vui lòng chọn cả file XML và PDF', 'error');
        return;
    }

    showLoading();

    try {
        const formData = new FormData();
        formData.append('xml', xmlFile);
        formData.append('pdf', pdfFile);
        formData.append('userName', userName);

        const response = await fetch(`${API_BASE}/upload`, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            showToast(`Upload thành công: ${data.data.invoice_template}-${data.data.invoice_number}`);
            document.getElementById('uploadForm').reset();
            document.getElementById('xmlFileName').textContent = 'Chưa chọn file';
            document.getElementById('pdfFileName').textContent = 'Chưa chọn file';
            document.getElementById('xmlFileName').classList.add('text-muted');
            document.getElementById('pdfFileName').classList.add('text-muted');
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

    if (pagination.totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    let html = '';

    // Previous button
    html += `
        <li class="page-item ${pagination.page === 1 ? 'disabled' : ''}">
            <a class="page-link" href="#" onclick="goToPage(${pagination.page - 1})">
                <i class="bi bi-chevron-left"></i>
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
                <i class="bi bi-chevron-right"></i>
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
    document.getElementById('searchForm').reset();
    currentFilters = {};
    currentPage = 1;
    document.getElementById('searchResultsTable').innerHTML = `
        <tr>
            <td colspan="6" class="text-center py-4 text-muted">
                <i class="bi bi-search fs-1 d-block mb-2"></i>
                Nhập điều kiện và nhấn Tìm kiếm
            </td>
        </tr>
    `;
    document.getElementById('pagination').innerHTML = '';
    document.getElementById('searchResultCount').textContent = '0 hóa đơn';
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
                        <span class="badge bg-primary fs-6">${invoice.invoice_template || ''}</span>
                        <span class="ms-2">${invoice.invoice_number || ''}</span>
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
                        <i class="bi bi-building me-2"></i>Bên bán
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
                        <i class="bi bi-person me-2"></i>Bên mua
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
                <i class="bi bi-list-ul me-2"></i>Chi tiết hàng hóa/dịch vụ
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
                    <i class="bi bi-clock me-1"></i>Upload lúc: ${new Date(invoice.created_at).toLocaleString('vi-VN')}
                </small>
            </div>
            <div class="col-md-6 text-md-end">
                <small class="text-muted">
                    <i class="bi bi-pc-display me-1"></i>IP: ${invoice.created_by_ip || '-'}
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
// Initialize
// ============================

document.addEventListener('DOMContentLoaded', () => {
    setupUploadZones();

    document.getElementById('uploadForm').addEventListener('submit', handleUpload);
    document.getElementById('searchForm').addEventListener('submit', handleSearch);

    // Load dashboard on startup
    loadDashboard();
});

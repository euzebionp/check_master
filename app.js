// Vistoria Pro - Main App Logic + SUPABASE BACKEND
const SUPABASE_URL = 'https://SUA_URL_AQUI.supabase.co'; // <--- INSIRA SUA URL DO SUPABASE AQUI
const SUPABASE_KEY = 'SUA_CHAVE_AQUI'; // <--- INSIRA SUA CHAVE ANON/PUBLIC AQUI
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const checklistsConfig = {
    leve: [
        { id: 'l1', title: 'CRLV em dia?', category: 'Documentação e Segurança' },
        { id: 'l2', title: 'Cinto de segurança (Tds)?', category: 'Documentação e Segurança' },
        { id: 'l3', title: 'Triângulo, Macaco, Chave?', category: 'Documentação e Segurança' },
        { id: 'l4', title: 'Extintor válido?', category: 'Documentação e Segurança' },
        { id: 'l5', title: 'Faróis Alto/Baixo?', category: 'Iluminação' },
        { id: 'l6', title: 'Lanternas/Freio traseiros?', category: 'Iluminação' },
        { id: 'l7', title: 'Setas/Pisca-alerta?', category: 'Iluminação' },
        { id: 'l8', title: 'Pneus dianteiros?', category: 'Pneus e Rodas' },
        { id: 'l9', title: 'Pneus traseiros?', category: 'Pneus e Rodas' },
        { id: 'l10', title: 'Estepe?', category: 'Pneus e Rodas' },
        { id: 'l11', title: 'Óleo / Água Radiador', category: 'Mecânica' }
    ],
    pesado: [
        { id: 'p1', title: 'Freio de serviço/Manete', category: 'Sistemas Pneumáticos e Freio' },
        { id: 'p2', title: 'Pressão de ar (Manômetro)', category: 'Sistemas Pneumáticos e Freio' },
        { id: 'p3', title: 'Rodas (Trincas/Danos)', category: 'Pneus (Específico)' },
        { id: 'p4', title: 'Pneus internos duplos', category: 'Pneus (Específico)' },
        { id: 'p5', title: 'Quinta roda (Travamento)', category: 'Transmissão e Acoplamento' },
        { id: 'p6', title: 'Pino rei e engates', category: 'Transmissão e Acoplamento' },
        { id: 'p7', title: 'Tacógrafo (Disco inserido)', category: 'Equipamentos Obrigatórios' },
        { id: 'p8', title: 'Cintas e Lonas de carga', category: 'Carga e Carroceria' },
        { id: 'p9', title: 'Travas do baú/porta', category: 'Carga e Carroceria' }
    ]
};

const app = {
    dbKey: 'vistoria_pro_db_v3',
    data: { users: [], vehicles: [], inspections: [] },
    currentUser: null, currentView: 'view-login',
    draft: {}, currentChecklist: [], signaturePad: null, isDrawing: false, currentVehicleFound: null,

    async init() {
        await this.loadData();
        this.initCanvas();
        document.querySelectorAll('.admin-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.admin-content').forEach(c => c.classList.add('hidden'));
                e.target.classList.add('active');
                document.getElementById(e.target.getAttribute('data-tab')).classList.remove('hidden');
            });
        });
    },

    // --- DB Management (Offline First + API) ---
    async loadData() {
        // 1. Tenta carregar do cache local (App "Vazio" na primeira instalação)
        const stored = localStorage.getItem(this.dbKey);
        if (stored) {
            this.data = JSON.parse(stored);
        } else {
            console.log("App recém-instalado (Cache Limpo). Aguardando Login para baixar a frota.");
        }
        // Não puxa a frota na inicialização. Deixa para o Pós-Login para ficar "Leve"!
    },
    saveData() {
        localStorage.setItem(this.dbKey, JSON.stringify(this.data));
    },

    // --- Sincronização Pós-Login (A Mágica do App Store) ---
    async performInitialSync() {
        this.toast('Baixando dados da sua empresa...');
        try {
            const [vRes, iRes] = await Promise.all([
                supabase.from('vehicles').select('*'),
                supabase.from('inspections').select('*').order('hora', { ascending: false })
            ]);
            
            if(vRes.data && !vRes.error) this.data.vehicles = vRes.data;
            if(iRes.data && !iRes.error) {
                const cloudInsp = iRes.data.map(r => ({...r, items: (typeof r.items === 'string' ? JSON.parse(r.items) : r.items)}));
                const pendentes = this.data.inspections.filter(i => i.sync === 'Pendente');
                this.data.inspections = [...pendentes, ...cloudInsp];
            }
            this.saveData(); // Cache local atualizado permanentemente para funcionar offline depois!
            this.toast('Frota sincronizada com sucesso!');
        } catch (e) {
            this.toast('Aviso Local: Usando frota salva no cachê.');
        }
    },

    // --- Utilities ---
    generateUUID: () => 'xxxx-xxxx-4xxx-yxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16);
    }),
    toast(msg) {
        const t = document.getElementById('toast');
        t.innerText = msg;
        t.classList.remove('hidden');
        setTimeout(() => t.classList.add('hidden'), 3500);
    },

    // --- AUTH ---
    async login() {
        const cpf = document.getElementById('login-cpf').value.trim();
        const btn = document.querySelector('[onclick="app.login()"]');
        if(!cpf) return this.toast('Digite o CPF (admin ou motorista para teste)');
        
        btn.innerText = "Autenticando...";
        let userList = this.data.users;

        // Tenta autenticar diretamente no Banco de Dados (Cloud)
        try {
            const uRes = await supabase.from('users').select('*');
            if(uRes.data && !uRes.error) {
                userList = uRes.data;
                this.data.users = userList; // Atualiza cache de usuários
                this.saveData();
            }
        } catch(e) {
            console.log("Offline login fallback.");
        }
        
        const user = userList.find(u => u.cpf === cpf && (u.status === 1 || u.status === true));
        
        if(!user) {
            btn.innerText = "Entrar";
            return this.toast('Acesso negado. Usuário não encontrado ou inativo.');
        }
        
        this.currentUser = user;
        
        // Antes de liberar a tela, faz a MÁGICA de baixar a Frota Exclusiva da Empresa:
        await this.performInitialSync();

        btn.innerText = "Entrar";

        if(user.role === 'Master') {
            this.renderAdminLists();
            this.switchView('view-admin');
        } else {
            document.getElementById('driver-name-display').innerText = user.nome;
            this.renderDriverDash();
            this.switchView('view-dashboard');
            document.getElementById('bottom-nav').classList.remove('hidden');
        }
    },
    logout() {
        this.currentUser = null;
        document.getElementById('bottom-nav').classList.add('hidden');
        this.switchView('view-login');
    },

    // --- NAVIGATION ---
    switchView(viewId) {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active', 'centered-view'));
        const v = document.getElementById(viewId);
        v.classList.add('active');
        if(viewId === 'view-login') v.classList.add('centered-view');
        this.currentView = viewId;
        window.scrollTo(0, 0);

        if(viewId === 'view-dashboard') this.renderDriverDash();
        if(viewId === 'view-history') this.renderDriverHistory();
        if(viewId === 'view-admin') this.renderAdminLists();
    },
    updateNav(el) {
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
        el.classList.add('active');
    },

    // --- ADMIN MODULE (API POSTS - SUPABASE) ---
    async addMotorista() {
        const nome = document.getElementById('form-mot-nome').value;
        const cpf = document.getElementById('form-mot-cpf').value;
        const cnh_numero = document.getElementById('form-mot-cnh').value;
        const cnh_categoria = document.getElementById('form-mot-cat').value;
        
        if(!nome || !cpf) return this.toast('Nome e CPF obrigatórios');
        const payload = { nome, cpf, cnh_numero, cnh_categoria, role: 'Motorista', status: true };
        
        try {
            const res = await supabase.from('users').insert([payload]);
            if(!res.error) {
                payload.status = true; // Supabase usa boolean
                this.data.users.push(payload);
                this.saveData(); this.renderAdminLists(); this.toast('Motorista Salvo na Nuvem!');
                document.getElementById('form-mot-nome').value = ''; document.getElementById('form-mot-cpf').value = '';
            } else {
                this.toast('Erro ao cadastrar: ' + res.error.message);
            }
        } catch(e) { this.toast('Erro Offline. Conecte à internet para cadastrar.') }
    },
    async addVeiculo() {
        const placa = document.getElementById('form-vei-placa').value;
        const frota = document.getElementById('form-vei-frota').value;
        const tipo = document.getElementById('form-vei-tipo').value;
        const marca = document.getElementById('form-vei-marca').value;

        if(!placa) return this.toast('Placa obrigatória');
        const payload = { placa, frota, tipo, marca, status: true };
        try {
            const res = await supabase.from('vehicles').insert([payload]);
            if(!res.error) {
                payload.status = true;
                this.data.vehicles.push(payload);
                this.saveData(); this.renderAdminLists(); this.toast('Veículo Salvo na Nuvem!');
            } else {
                this.toast('Erro ao criar veículo: ' + res.error.message);
            }
        } catch(e) { this.toast('Erro Offline. Conecte-se para criar veículo.') }
    },
    async toggleMotorista(cpf) {
        try {
            const user = this.data.users.find(u=>u.cpf===cpf);
            if(!user) return;
            const currentStatus = user.status === 1 || user.status === true;
            const newStatus = !currentStatus;
            
            const res = await supabase.from('users').update({ status: newStatus }).eq('cpf', cpf);
            if(!res.error) {
                user.status = newStatus;
                this.saveData(); this.renderAdminLists();
            }
        } catch(e) { this.toast("Modo Offline: Não alterado."); }
    },
    async toggleVeiculo(placa) {
        try {
             const veic = this.data.vehicles.find(v=>v.placa===placa);
             if(!veic) return;
             const currentStatus = veic.status === 1 || veic.status === true;
             const newStatus = !currentStatus;
             
            const res = await supabase.from('vehicles').update({ status: newStatus }).eq('placa', placa);
            if(!res.error) {
                veic.status = newStatus;
                this.saveData(); this.renderAdminLists();
            }
        } catch(e) { this.toast("Modo Offline: Não alterado."); }
    },
    renderAdminLists() {
        document.getElementById('list-motoristas').innerHTML = this.data.users.filter(u=>u.role!=='Master').map((u) => `
            <li class="history-item">
                <div class="details"><b>${u.nome}</b><div class="subtitle">CPF: ${u.cpf} | CNH: ${u.cnh_numero||'N/A'} - ${u.cnh_categoria||'-'}</div></div>
                <button class="neu-btn ${(u.status === 1 || u.status === true) ? 'primary-text' : 'danger-text'}" onclick="app.toggleMotorista('${u.cpf}')">
                    ${(u.status === 1 || u.status === true) ? 'Ativo' : 'Inativo'}
                </button>
            </li>`).join('');

        document.getElementById('list-veiculos').innerHTML = this.data.vehicles.map((v) => `
            <li class="history-item">
                <div class="details"><b>${v.placa}</b> (Fr: ${v.frota})<div class="subtitle">${v.marca||''} | ${v.tipo}</div></div>
                <button class="neu-btn ${(v.status === 1 || v.status === true) ? 'primary-text' : 'danger-text'}" onclick="app.toggleVeiculo('${v.placa}')">
                    ${(v.status === 1 || v.status === true) ? 'Ativo' : 'Inativo'}
                </button>
            </li>`).join('');

        const rList = document.getElementById('list-relatorios');
        rList.innerHTML = this.data.inspections.map(i => this.createHistoryItemHtml(i, true)).join('');
        if(this.data.inspections.length === 0) rList.innerHTML = '<p class="text-center subtitle">Nenhuma vistoria registrada.</p>';
    },

    // --- INSPECTION & DRIVER LOGIC ---
    startInspection() {
        this.draft = {
            id: this.generateUUID(), driver_cpf: this.currentUser.cpf, driver_name: this.currentUser.nome,
            hora: new Date().toISOString(), veiculo_placa: null, tipo_veiculo: null,
            status_final: 1, sync: 'Pendente', items: {}, signature: null, gps: null
        };

        if(navigator.geolocation) {
             navigator.geolocation.getCurrentPosition(pos => { this.draft.gps = `${pos.coords.latitude},${pos.coords.longitude}`; }, err => {});
        }

        this.currentVehicleFound = null;
        document.getElementById('vehicle-search-input').value = "";
        document.getElementById('vehicle-found-card').classList.add('hidden');
        document.getElementById('vehicle-error').classList.add('hidden');
        document.getElementById('btn-step1-next').classList.add('hidden');
        
        this.showStep(1); this.clearSignature();
        document.getElementById('validation-error').classList.add('hidden');
        this.switchView('view-inspection');
    },

    searchVehicle() {
        const query = document.getElementById('vehicle-search-input').value.trim().toUpperCase();
        if(!query) return this.toast('Digite a placa ou frota');
        
        const v = this.data.vehicles.find(v => (v.placa.toUpperCase() === query || v.frota.toUpperCase() === query) && (v.status === 1 || v.status === true));
        
        const card = document.getElementById('vehicle-found-card');
        const err = document.getElementById('vehicle-error');
        const btnNext = document.getElementById('btn-step1-next');
        
        if(v) {
            this.currentVehicleFound = v;
            document.getElementById('found-placa').innerText = v.placa;
            document.getElementById('found-frota').innerText = v.frota || '-';
            document.getElementById('found-marca').innerText = v.marca || '-';
            document.getElementById('found-tipo').innerText = v.tipo;
            
            err.classList.add('hidden');
            card.classList.remove('hidden');
            btnNext.classList.remove('hidden');
        } else {
            this.currentVehicleFound = null;
            card.classList.add('hidden');
            btnNext.classList.add('hidden');
            err.classList.remove('hidden');
        }
    },

    showStep(stepNum) {
        document.querySelectorAll('.step').forEach(s => s.classList.add('hidden'));
        document.getElementById('step-' + stepNum).classList.remove('hidden');
        document.getElementById('step-indicator').innerText = stepNum + '/3';
        this.currentStep = stepNum;
        if (stepNum === 3) this.resizeCanvas();
    },

    nextStep() {
        if (this.currentStep === 1) {
            const veic = this.currentVehicleFound;
            if(!veic) return this.toast('Busque um veículo antes de avançar.');
            
            this.draft.veiculo_placa = veic.placa; this.draft.tipo_veiculo = veic.tipo;
            
            this.currentChecklist = [...checklistsConfig.leve];
            if(veic.tipo === 'Pesado') this.currentChecklist = [...this.currentChecklist, ...checklistsConfig.pesado];
            
            if(Object.keys(this.draft.items).length === 0) {
                this.currentChecklist.forEach(i => { this.draft.items[i.id] = { status: null, obs: '', photo: null }; });
            }
            document.getElementById('tipo-veiculo-display').innerText = veic.tipo;
            this.renderChecklist(); this.showStep(2);
        } else if (this.currentStep === 2) {
            const errMsg = document.getElementById('validation-error');
            errMsg.classList.add('hidden'); let isValid = true;
            Object.keys(this.draft.items).forEach(k => {
                const item = this.draft.items[k];
                if(item.status === null || (item.status === 0 && (!item.obs || !item.photo))) isValid = false;
                const btnBox = document.getElementById(`box-${k}`);
                if(btnBox) btnBox.className = `check-item neu-inner ${(item.status === null || (item.status === 0 && (!item.obs || !item.photo))) ? 'danger-border' : ''}`;
            });
            if(!isValid) { errMsg.classList.remove('hidden'); return this.toast('Responda todos os itens! Foto p/ falhas!'); }
            this.showStep(3);
        }
    },
    prevStep() { if (this.currentStep > 1) this.showStep(this.currentStep - 1); },

    // --- CHECKLIST DOM ---
    renderChecklist() {
        document.getElementById('checklist-container').innerHTML = this.currentChecklist.map(item => {
            const d = this.draft.items[item.id];
            return `
                <div class="check-item neu-inner" id="box-${item.id}">
                    <div class="check-title">${item.title} <div class="subtitle" style="font-weight: 400">${item.category}</div></div>
                    <div class="check-actions">
                        <div class="check-btn btn-ok ${d.status === 1 ? 'active' : ''}" onclick="app.toggleItem('${item.id}', 1)"><span class="material-icons-round">thumb_up</span> Conforme</div>
                        <div class="check-btn btn-nok ${d.status === 0 ? 'active' : ''}" onclick="app.toggleItem('${item.id}', 0)"><span class="material-icons-round">thumb_down</span> Falha</div>
                    </div>
                    <div id="obs-${item.id}" class="observation-box m-t ${d.status === 0 ? '' : 'hidden'}" style="background:var(--neu-light)">
                        <span class="danger-text text-center block m-t" style="display:block;margin-bottom:10px;">Foto e Descrição Obrigatórias</span>
                        <div class="photo-input-container">
                            <label class="neu-btn photo-btn"><span class="material-icons-round">photo_camera</span> Foto
                                <input type="file" accept="image/*" capture="environment" class="hidden" onchange="app.handlePhoto(event, '${item.id}')">
                            </label>
                            <span id="photo-status-${item.id}" class="subtitle" style="font-size:0.8rem">${d.photo ? '✅ OK' : '⚠️ Pendente'}</span>
                        </div>
                        <input type="text" class="neu-input" placeholder="Descreva (obrigatório)" value="${d.obs}" onchange="app.updateObs('${item.id}', this.value)">
                    </div>
                </div>
            `;
        }).join('');
    },
    toggleItem(id, st) { this.draft.items[id].status = st; this.renderChecklist(); },
    updateObs(id, t) { this.draft.items[id].obs = t; },
    handlePhoto(e, id) {
        const file = e.target.files[0];
        if(file) {
            const reader = new FileReader();
            reader.onload = ev => { this.draft.items[id].photo = ev.target.result; this.renderChecklist(); };
            reader.readAsDataURL(file);
        }
    },

    // --- ASSINATURA ---
    initCanvas() {
        const c = document.getElementById('signature-pad'); this.signaturePad = c; const ctx = c.getContext('2d');
        const getP = (e) => { const r = c.getBoundingClientRect(); return e.touches ? { x: e.touches[0].clientX - r.left, y: e.touches[0].clientY - r.top } : { x: e.clientX - r.left, y: e.clientY - r.top }; };
        const sP = (e) => { e.preventDefault(); this.isDrawing = true; const p = getP(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const dR = (e) => { e.preventDefault(); if(!this.isDrawing) return; const p = getP(e); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#2d3748'; };
        const eP = (e) => { e.preventDefault(); this.isDrawing = false; };
        c.addEventListener('mousedown', sP); c.addEventListener('mousemove', dR); c.addEventListener('mouseup', eP); c.addEventListener('mouseout', eP);
        c.addEventListener('touchstart', sP); c.addEventListener('touchmove', dR); c.addEventListener('touchend', eP);
    },
    resizeCanvas() {
        const c = this.signaturePad; const r = Math.max(window.devicePixelRatio||1,1);
        c.width = c.offsetWidth * r; c.height = c.offsetHeight * r; c.getContext("2d").scale(r, r);
    },
    clearSignature() { this.signaturePad.getContext('2d').clearRect(0,0,this.signaturePad.width,this.signaturePad.height); },
    
    // --- COMPLETION & SYNC ---
    finishInspection() {
        this.draft.signature = this.signaturePad.toDataURL();
        this.draft.status_final = Object.values(this.draft.items).some(i => i.status === 0) ? 0 : 1;
        this.data.inspections.unshift(this.draft);
        this.saveData(); // Salva offline primeiro (PWA Cache)
        this.toast('Vistoria Salva Offline! Lembre-se de Sincronizar.');
        this.switchView('view-dashboard');
    },

    myInspections() { return !this.currentUser ? [] : this.data.inspections.filter(i => i.driver_cpf === this.currentUser.cpf); },
    renderDriverDash() {
        const my = this.myInspections();
        document.getElementById('recent-inspections').innerHTML = my.length ? my.slice(0,3).map(i => this.createHistoryItemHtml(i)).join('') : '<p class="text-center subtitle">Nenhuma vistoria recente.</p>';
    },
    renderDriverHistory() {
        const my = this.myInspections();
        document.getElementById('full-history-list').innerHTML = my.length ? my.map(i => this.createHistoryItemHtml(i)).join('') : '<p class="text-center subtitle">Nenhuma vistoria no histórico.</p>';
    },

    createHistoryItemHtml(i, isAdmin = false) {
        const isOk = i.status_final === 1; const sub = new Date(i.hora).toLocaleString('pt-BR');
        return `
            <li class="history-item" onclick="app.openReport('${i.id}')" style="cursor: pointer;">
                <div class="details">
                    <b>${i.veiculo_placa}</b> <span class="subtitle">(${i.tipo_veiculo})</span>
                    <div class="subtitle">${sub}</div>
                    ${isAdmin ? `<div class="subtitle">Mot: ${i.driver_name}</div>` : ''}
                    <div class="subtitle" style="color: ${i.sync === 'Pendente'?'var(--color-warning)':'var(--color-primary)'}; font-size: 0.8rem;">
                        ${i.sync}
                    </div>
                </div>
                <div style="font-size: 2rem; color: ${isOk ? 'var(--color-success)' : 'var(--color-danger)'};"><span class="material-icons-round">${isOk ? 'check_circle' : 'error'}</span></div>
            </li>
        `;
    },

    openReport(id) {
        const p = this.data.inspections.find(i => i.id === id);
        if(!p) return this.toast('Relatório não encontrado.');

        const r = document.getElementById('report-content');
        
        let html = `
            <div class="neu-card">
                <h3 class="primary-text text-center">Resumo da Vistoria</h3>
                <p class="subtitle text-center" style="font-size: 0.7rem; margin-bottom:1rem;">ID: ${p.id}</p>
                <div>
                    <p class="m-t" style="margin-top:0.5rem"><b>Veículo:</b> ${p.veiculo_placa}</p>
                    <p style="margin-top:0.5rem"><b>Data:</b> ${new Date(p.hora).toLocaleString('pt-BR')}</p>
                    <p style="margin-top:0.5rem"><b>Vistoriador:</b> ${p.driver_name || p.driver_cpf}</p>
                    <p style="margin-top:0.5rem"><b>Resultado:</b> <span class="${p.status_final===1?'success-text':'danger-text'}">
                        ${p.status_final===1 ? 'APROVADO ✅' : 'REPROVADO ❌'}</span>
                    </p>
                </div>
            </div>
            
            <h3 class="step-title m-t" style="margin-bottom: 1rem;">Itens Verificados (${p.tipo_veiculo})</h3>
        `;

        const fullChecklist = [...checklistsConfig.leve, ...checklistsConfig.pesado]; // Para servir de dicionário de títulos
        
        Object.keys(p.items).forEach(k => {
            const itemDraft = p.items[k];
            const def = fullChecklist.find(c => c.id === k);
            if(def) {
                html += `
                <div class="check-item neu-inner ${itemDraft.status===0?'danger-border':''}" style="margin-bottom: 0.5rem; padding: 0.8rem;">
                    <div class="flex-between">
                        <div>
                            <div style="font-weight:600; font-size: 0.9rem;">${def.title}</div>
                            <div class="subtitle" style="font-size: 0.75rem;">${def.category}</div>
                        </div>
                        <span class="${itemDraft.status===1?'success-text':'danger-text'}">
                            ${itemDraft.status===1?'Conforme 👍':'Falha 👎'}
                        </span>
                    </div>
                    ${itemDraft.status === 0 ? `
                        <div style="background:var(--bg-color); padding:0.8rem; border-radius:0.5rem; margin-top:0.5rem; box-shadow: var(--shadow-inner-sm); display: flex; justify-content: space-between; gap: 1rem; align-items: center; flex-wrap: wrap;">
                            <div style="flex: 1; min-width: 150px;">
                                <p class="danger-text" style="font-size: 0.85rem; margin: 0;"><b>Avaria/Obs:</b> ${itemDraft.obs}</p>
                            </div>
                            ${itemDraft.photo ? `<img src="${itemDraft.photo}" style="width:40%; max-width: 150px; border-radius:0.5rem; border: 1px solid #ccc;"/>` : ''}
                        </div>
                    ` : ''}
                </div>`;
            }
        });

        html += `
            <div class="neu-card m-t text-center" style="padding: 1rem;">
                <h3 style="font-size: 1rem;">Assinatura</h3>
                ${p.signature ? `<img src="${p.signature}" style="width:40%; max-width: 200px; border-radius:0.5rem; border: 1px dashed #ccc; margin-top:0.5rem; background:white; padding: 0.5rem;"/>` : '<p>Sem assinatura</p>'}
            </div>
        `;

        r.innerHTML = html;
        this.switchView('view-report-detail');
        window.scrollTo(0,0);
    },
    
    closeReport() {
        if(this.currentUser.role === 'Master') this.renderAdminLists(), this.switchView('view-admin');
        else this.renderDriverHistory(), this.switchView('view-history');
    },

    async syncData() {
        const pendentes = this.data.inspections.filter(i => i.sync === 'Pendente');
        if(pendentes.length === 0) return this.toast('Tudo já está Sincronizado!');

        try {
            const btn = document.querySelector('[onclick="app.syncData()"]');
            btn.innerHTML = `<span class="material-icons-round">sync</span> Sincronizando (${pendentes.length})...`;
            
            const payload = pendentes.map(p => ({
                id: p.id,
                driver_cpf: p.driver_cpf,
                driver_name: p.driver_name,
                hora: p.hora,
                veiculo_placa: p.veiculo_placa,
                tipo_veiculo: p.tipo_veiculo,
                status_final: p.status_final,
                items: p.items,
                signature: p.signature,
                gps: p.gps,
                sync: "Sincronizado Cloud ☁️"
            }));

            const res = await supabase.from('inspections').upsert(payload, { onConflict: 'id' });
            
            if(!res.error) {
                this.data.inspections.forEach(i => { if(i.sync === 'Pendente') i.sync = 'Sincronizado Cloud ☁️'; });
                this.saveData();
                this.renderDriverHistory();
                this.toast('Dados Enviados para o Banco com Sucesso!');
            } else {
                this.toast('Erro no servidor: ' + res.error.message);
            }
            btn.innerHTML = `<span class="material-icons-round">cloud_sync</span> Sincronizar Tudo`;
        } catch(e) {
            this.toast('Você está offline. Conecte-se para sincronizar.');
            const btn = document.querySelector('[onclick="app.syncData()"]');
            btn.innerHTML = `<span class="material-icons-round">cloud_sync</span> Sincronizar Tudo`;
        }
    }
};

window.onload = () => app.init();

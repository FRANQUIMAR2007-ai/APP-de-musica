import os
import sys
import sqlite3
import subprocess
import json
import time
import shutil
from pathlib import Path
from datetime import datetime

# ============================================================
# RendaBot_part3.py
# Fundação do RendaBot MAX FULL
# - cria estrutura de pastas
# - cria banco rendabot.db com todas tabelas
# - injeta usuário MASTER
# - cria arquivos base do projeto
# - gera requirements.txt
# - instala dependências
# ============================================================

# 1. Caminhos principais
ROOT = Path.cwd() / "RendaBot"
DIRS = {
    "config": ROOT / "config",
    "modules": ROOT / "modules",
    "utils": ROOT / "utils",
    "ui": ROOT / "ui",
    "data": ROOT / "data",
    "logs": ROOT / "logs",
    "output": ROOT / "output",
    "ebooks": ROOT / "output" / "ebooks",
    "audiobooks": ROOT / "output" / "audiobooks",
    "planilhas": ROOT / "output" / "planilhas",
    "divulgacao": ROOT / "output" / "divulgacao",
    "publicar": ROOT / "output" / "publicar",
    "tmp_build": ROOT / "output" / "tmp_build",
}
DB_PATH = DIRS["data"] / "rendabot.db"
FERNET_KEY_PATH = Path.home() / ".rendabot" / "fernet.key"

# ============================================================
# 2. Funções utilitárias básicas de log
# ============================================================
def log(msg):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"[RendaBot-SETUP {ts}] {msg}")

def slowprint(msg, delay=0.02):
    for ch in msg:
        sys.stdout.write(ch)
        sys.stdout.flush()
        time.sleep(delay)
    sys.stdout.write("\n")
    sys.stdout.flush()

# ============================================================
# 3. Criar diretórios
# ============================================================
def ensure_dirs():
    for name, path in DIRS.items():
        path.mkdir(parents=True, exist_ok=True)
        log(f"✓ Pasta criada/confirmada: {path}")

    # pasta ~/.rendabot
    fernet_dir = Path.home() / ".rendabot"
    fernet_dir.mkdir(parents=True, exist_ok=True)
    log(f"✓ Pasta criada/confirmada (chaves locais): {fernet_dir}")

# ============================================================
# 4. Gerar chave de criptografia local (Fernet compatível futura)
#    Obs: aqui a gente só gera e salva bytes randômicos 32 bytes base64-like
#    A IA final pode trocar por cryptography.fernet.Fernet.generate_key()
# ============================================================
def init_local_key():
    if FERNET_KEY_PATH.exists():
        log("Chave Fernet já existe, ok.")
        return
    import base64, os as _os
    key = base64.urlsafe_b64encode(_os.urandom(32))
    with open(FERNET_KEY_PATH, "wb") as f:
        f.write(key)
    log(f"🔥 Chave Fernet criada em {FERNET_KEY_PATH} (NÃO compartilhar).")

# ============================================================
# 5. Criar / atualizar requirements.txt
# ============================================================
REQUIREMENTS = """\
flask
requests
cryptography
pyyaml
apscheduler
pandas
openpyxl
reportlab
pyttsx3
pydub
ttkbootstrap
pillow
pyinstaller
"""

def write_requirements():
    req_path = ROOT / "requirements.txt"
    with open(req_path, "w", encoding="utf-8") as f:
        f.write(REQUIREMENTS)
    log(f"📦 requirements.txt criado em {req_path}")

# ============================================================
# 6. Instalar dependências automaticamente
# ============================================================
def install_deps():
    slowprint("⏳ Instalando dependências do RendaBot (isso pode demorar)...", 0.01)

    python_exec = sys.executable  # usa o python atual
    req_file = str(ROOT / "requirements.txt")

    try:
        subprocess.check_call([python_exec, "-m", "pip", "install", "-r", req_file])
        log("✅ Dependências instaladas com sucesso.")
    except subprocess.CalledProcessError as e:
        log(f"⚠️ Erro instalando dependências: {e}. Continue manualmente se precisar.")

# ============================================================
# 7. Criar banco de dados e tabelas
# ============================================================

CREATE_TABLES_SQL = [
    # 1. users
    """
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT,
        email TEXT UNIQUE,
        senha_hash TEXT,
        telefone TEXT,
        papel TEXT,
        status TEXT,
        criado_em TEXT,
        ultimo_login TEXT,
        pix_status TEXT,
        saldo_disponivel REAL DEFAULT 0.0,
        saldo_pendente REAL DEFAULT 0.0,
        bots_ativos TEXT
    );
    """,

    # 2. confirmacoes
    """
    CREATE TABLE IF NOT EXISTS confirmacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        criado_em TEXT,
        usuario_id INTEGER,
        tipo_acao TEXT,
        produtor_nome TEXT,
        genero TEXT,
        valor_sugerido REAL,
        valor_final REAL,
        plataforma TEXT,
        pedido_json TEXT,
        metodo_preferido TEXT,
        codigo_verificacao TEXT,
        status TEXT,
        resposta_em TEXT,
        aprovado_por INTEGER
    );
    """,

    # 3. banco_renda
    """
    CREATE TABLE IF NOT EXISTS banco_renda (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT,
        tipo TEXT,
        origem TEXT,
        descricao TEXT,
        valor REAL,
        saldo_resultante REAL
    );
    """,

    # 4. saldo_usuario
    """
    CREATE TABLE IF NOT EXISTS saldo_usuario (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id INTEGER,
        ts TEXT,
        tipo TEXT,
        descricao TEXT,
        valor REAL,
        saldo_resultante REAL
    );
    """,

    # 5. produtos
    """
    CREATE TABLE IF NOT EXISTS produtos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT,
        nome TEXT,
        categoria TEXT,
        tipo_produto TEXT,
        dono_usuario_id INTEGER,
        preco_atual REAL,
        custo REAL,
        margem REAL,
        destino_plataformas TEXT,
        caminho_pacote TEXT,
        status TEXT,
        vendas_total INTEGER DEFAULT 0,
        lucro_total REAL DEFAULT 0,
        ultima_venda TEXT
    );
    """,

    # 6. afiliados
    """
    CREATE TABLE IF NOT EXISTS afiliados (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id INTEGER,
        produto_id INTEGER,
        plataforma TEXT,
        link_afiliado TEXT,
        cliques INTEGER,
        vendas INTEGER,
        comissao_total REAL,
        ultima_atualizacao TEXT
    );
    """,

    # 7. publicacoes
    """
    CREATE TABLE IF NOT EXISTS publicacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT,
        usuario_id INTEGER,
        produto_id INTEGER,
        tipo_conteudo TEXT,
        destino TEXT,
        url_publicado TEXT,
        status TEXT,
        preco REAL,
        lucro_previsto REAL,
        confirmacao_id INTEGER
    );
    """,

    # 8. estoque
    """
    CREATE TABLE IF NOT EXISTS estoque (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        produto_id INTEGER,
        tipo_estoque TEXT,
        qtd INTEGER,
        fornecedor TEXT,
        custo_fornecedor REAL,
        url_fornecedor TEXT,
        observacao TEXT
    );
    """,

    # 9. tarefas
    """
    CREATE TABLE IF NOT EXISTS tarefas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        criado_em TEXT,
        nome TEXT,
        tipo TEXT,
        config_json TEXT,
        proxima_execucao TEXT,
        intervalo_segundos INTEGER,
        ativo INTEGER DEFAULT 1
    );
    """,

    # 10. contas
    """
    CREATE TABLE IF NOT EXISTS contas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id INTEGER,
        provider TEXT,
        status TEXT,
        ultimo_refresh TEXT,
        expira_em TEXT,
        escopos TEXT,
        metadata_json TEXT
    );
    """,

    # 11. chat_mensagens
    """
    CREATE TABLE IF NOT EXISTS chat_mensagens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT,
        remetente_id INTEGER,
        destinatario_id INTEGER,
        mensagem TEXT,
        lida INTEGER DEFAULT 0
    );
    """,

    # 12. logs_evento
    """
    CREATE TABLE IF NOT EXISTS logs_evento (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT,
        origem TEXT,
        nivel TEXT,
        mensagem TEXT
    );
    """
]

def init_database():
    log(f"🗄 Criando / atualizando banco em {DB_PATH}")
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    for stmt in CREATE_TABLES_SQL:
        cur.execute(stmt)

    # Inserir usuário MASTER inicial, se não existe
    cur.execute("SELECT id FROM users WHERE papel='master'")
    row = cur.fetchone()
    if not row:
        agora = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        cur.execute("""
            INSERT INTO users
            (nome, email, senha_hash, telefone, papel, status, criado_em, ultimo_login, pix_status, saldo_disponivel, saldo_pendente, bots_ativos)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            "ADM MASTER",
            "admin@local",
            "admin",  # o dono deve trocar depois manualmente
            "+5500000000000",
            "master",
            "ativo",
            agora,
            agora,
            "pago",
            0.0,
            0.0,
            json.dumps([]),
        ))
        log("👑 Usuário MASTER inicial inserido (email=admin@local / senha=admin).")

    # Criar primeira linha no banco_renda se vazio
    cur.execute("SELECT COUNT(*) FROM banco_renda")
    count = cur.fetchone()[0]
    if count == 0:
        cur.execute("""
            INSERT INTO banco_renda (ts, tipo, origem, descricao, valor, saldo_resultante)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "entrada",
            "init",
            "Inicialização do Banco de Renda",
            0.0,
            0.0
        ))
        log("🏦 Banco de Renda inicializado com saldo 0.0.")

    conn.commit()
    conn.close()
    log("✅ Banco pronto.")

# ============================================================
# 8. Criar arquivos base de configuração e módulos iniciais
#    (placeholders - para o sistema já ter onde escrever)
# ============================================================

FILES_BASE = {
    # README
    "README.txt": """RendaBot MAX FULL
Sistema de automação de renda digital, dropshipping, afiliados e gerenciamento financeiro.
Esse projeto foi gerado automaticamente pelo instalador.
Use app.py (desktop) e web_app.py (painel web).
""",

    # .gitignore
    ".gitignore": """__pycache__/
venv/
*.pyc
*.pyo
*.pyd
*.spec
*.log
*.bak
output/tmp_build/
config/accounts.yml.enc
~/.rendabot/fernet.key
RendaBot/dist/
RendaBot/build/
""",

    # config/settings.yml
    "config/settings.yml": """# Configurações gerais do RendaBot
modo_execucao: "simulacao"
moeda: "BRL"
idioma: "pt-BR"
whatsapp_admin: "+5500000000000"
publicar_sem_confirmacao: false
""",

    # utils/status_manager.py
    "utils/status_manager.py": r'''import os, datetime, threading

LOG_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "logs", "rendabot.log")
_lock = threading.Lock()

def _write_line(line: str):
    os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
    with _lock:
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(line + "\n")

def _ts():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

def info(origem, msg):
    line = f"[{_ts()}][INFO][{origem}] {msg}"
    print(line)
    _write_line(line)

def warn(origem, msg):
    line = f"[{_ts()}][WARN][{origem}] {msg}"
    print(line)
    _write_line(line)

def error(origem, msg):
    line = f"[{_ts()}][ERROR][{origem}] {msg}"
    print(line)
    _write_line(line)

def critical(origem, msg):
    line = f"[{_ts()}][CRITICAL][{origem}] {msg}"
    print(line)
    _write_line(line)
''',

    # utils/db_helper.py
    "utils/db_helper.py": r'''import os, sqlite3

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "rendabot.db")

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn
''',

    # modules/logger_audit.py
    "modules/logger_audit.py": r'''from utils import db_helper
from utils import status_manager
from datetime import datetime

class LoggerAudit:
    def registrar(self, origem: str, nivel: str, mensagem: str):
        status_manager.info(origem, f"[{nivel}] {mensagem}")
        conn = db_helper.get_connection()
        cur = conn.cursor()
        cur.execute("""
            INSERT INTO logs_evento (ts, origem, nivel, mensagem)
            VALUES (?, ?, ?, ?)
        """, (
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            origem,
            nivel,
            mensagem
        ))
        conn.commit()
        conn.close()
''',

    # modules/core_base.py
    "modules/core_base.py": r'''from modules.logger_audit import LoggerAudit
from utils import status_manager

class CoreBase:
    def __init__(self, nome_modulo: str):
        self.nome_modulo = nome_modulo
        self.audit = LoggerAudit()

    def log_info(self, msg: str):
        status_manager.info(self.nome_modulo, msg)
        self.audit.registrar(self.nome_modulo, "info", msg)

    def log_warn(self, msg: str):
        status_manager.warn(self.nome_modulo, msg)
        self.audit.registrar(self.nome_modulo, "warn", msg)

    def log_error(self, msg: str):
        status_manager.error(self.nome_modulo, msg)
        self.audit.registrar(self.nome_modulo, "error", msg)
''',

    # modules/placeholder_modules.txt
    "modules/_README_PLACEHOLDERS.txt": """Este diretório 'modules/' vai conter:
- auth_guardian.py
- security_vault.py
- token_refresher.py
- account_manager.py
- confirmation_manager.py
- confirmation_listener.py
- confirmation_webbridge.py
- notifier.py
- ia_engine.py
- niche_scanner.py
- content_guard.py
- pricing.py
- content_generator.py
- tts_engine.py
- cover_generator.py
- spreadsheet_engine.py
- promo_engine.py
- affiliate_engine.py
- dropship_manager.py
- bank_manager.py
- growth_brain.py
- scheduler.py
- updater.py
- web_chat_manager.py
- user_profile_manager.py

Eles serão preenchidos em partes futuras.
Todos devem herdar de CoreBase quando fizer sentido, gravar auditoria e usar db_helper para acessar o banco.
""",

    # ui/theme.py
    "ui/theme.py": r'''THEME = {
    "modo": "dark",
    "bg": "#0f172a",
    "panel": "#1e293b",
    "accent": "#38bdf8",
    "text_main": "#f8fafc",
    "text_dim": "#94a3b8"
}
''',

    # ui/components.py
    "ui/components.py": r'''# Aqui futuramente vão ficar componentes reutilizáveis
# para a interface Tkinter/ttkbootstrap:
# - barra de progresso visual
# - mini log somente leitura
# - cards de saldo / vendas
''',

    # logs/rendabot.log inicial vazio
    "logs/rendabot.log": "",
    "logs/notifier.log": "",

    # app.py base
    "app.py": r'''# Interface Desktop inicial (rascunho)
# Ela será expandida em partes futuras:
# - Abas: Dashboard, Ebooks & Áudio, Planilhas, Afiliados,
#         Dropship / Estoque, Banco de Renda, Confirmações,
#         Contas & Carteiras, Configurações
print("RendaBot Desktop Stub - a interface Tkinter/ttkbootstrap será gerada em etapa futura.")
''',

    # web_app.py base
    "web_app.py": r'''# Painel Web Flask inicial (rascunho)
# Será expandido para:
# - /login
# - /me/dashboard
# - /me/produtos
# - /me/minhas-vendas
# - /me/bots
# - /me/chat [GET/POST]
# - /me/saque
# - /admin/usuarios
# - /admin/usuarios/<id>
# - /admin/confirmacoes [GET]
# - /admin/confirmacoes/<codigo>/aprovar [POST]
# - /admin/confirmacoes/<codigo>/recusar [POST]
# - /financeiro/saldo-geral
# - /financeiro/saldo-usuario/<id>
# - /checkout/pix
print("RendaBot Web Stub - as rotas Flask serão implementadas em etapa futura.")
''',
}

def write_base_files():
    for rel_path, content in FILES_BASE.items():
        abs_path = ROOT / rel_path
        abs_dir = abs_path.parent
        abs_dir.mkdir(parents=True, exist_ok=True)
        mode = "wb" if isinstance(content, bytes) else "w"
        with open(abs_path, mode, encoding="utf-8" if mode=="w" else None) as f:
            f.write(content)
        log(f"📝 Arquivo criado: {abs_path}")

# ============================================================
# 9. Execução principal da Parte 3
# ============================================================
def main():
    slowprint("🚀 INICIANDO SETUP BASE DO RENDABOT MAX FULL (PARTE 3)...", 0.01)

    ensure_dirs()
    init_local_key()
    write_requirements()

    # criar DB + tabelas + usuário master
    init_database()

    # gerar arquivos iniciais do projeto (placeholders)
    write_base_files()

    # instalar dependências
    install_deps()

    slowprint("✅ PARTE 3 FINALIZADA. Agora você tem:", 0.01)
    slowprint("   - Estrutura RendaBot/ criada", 0.01)
    slowprint("   - Banco rendabot.db com todas as tabelas", 0.01)
    slowprint("   - Usuário MASTER (admin@local / admin)", 0.01)
    slowprint("   - requirements.txt pronto e libs instaladas", 0.01)
    slowprint("   - app.py e web_app.py base criados", 0.01)
    slowprint("   - Pronto para receber as próximas partes (4+)", 0.01)

if __name__ == "__main__":
    main()

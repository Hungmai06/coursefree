// Standalone, loopback-only MySQL for Windows development. This never connects to MySQL80.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const net = require('node:net');
const root = path.resolve(__dirname, '../../.local-mysql');
const config = path.join(root, 'my.ini');
const bin = path.join(process.env.ProgramFiles || '', 'MySQL/MySQL Server 8.0/bin');
const exe = path.join(bin,'mysqld.exe');
const port = 3317;
const secret = () => 'vF7_' + randomBytes(32).toString('hex');
const forward = p => p.replaceAll('\\', '/');
function listening() {
  return new Promise(resolve => {
    const sock = net.connect(port,'127.0.0.1');
    sock.on('connect',()=>{ sock.destroy(); resolve(true); });
    sock.on('error',()=>resolve(false));
  });
}
async function main() {
  const init = process.argv.includes('--init');
  if (!init && !fs.existsSync(path.join(root, 'active'))) return;
  if (!init && !fs.existsSync(path.resolve(__dirname,'../node_modules/.mysql-client/index.js'))) {
    execFileSync(process.execPath,[path.join(__dirname,'mysql.cjs'),'--local']);
    execFileSync(process.execPath,[require.resolve('prisma'),'generate','--schema',path.join(__dirname,'schema.mysql-local.prisma')], {stdio:'inherit'});
  }
  if (init) {
    if (await listening()) throw Error('Port 3317 in use');
    fs.mkdirSync(root);
    fs.writeFileSync(config, [
      '[mysqld]', 'basedir="'+forward(path.dirname(bin))+'"','datadir="'+forward(root)+'/data"',
      'bind-address=127.0.0.1', 'port='+port, 'mysqlx=OFF', 'skip-log-bin',
      'character-set-server=utf8mb4', 'collation-server=utf8mb4_unicode_ci',
      'log-error="'+forward(root)+'/mysql.log"', 'innodb-buffer-pool-size=128M',
    ].join('\n')+'\n');
    const pass = secret(), admin = secret();
    fs.writeFileSync(path.join(root,'admin.cnf'),'[client]\nprotocol=tcp\nhost=127.0.0.1\nport='+port+'\nuser=root\npassword='+admin+'\n');
    fs.writeFileSync(path.join(root,'connection.env'),'MYSQL_DATABASE_URL=mysql://coursefree:'+pass+'@127.0.0.1:'+port+'/coursefree?connection_limit=8\n');
    fs.writeFileSync(path.join(root,'setup.sql'),[
      "ALTER USER 'root'@'localhost' IDENTIFIED BY '"+admin+"';",
      'CREATE DATABASE coursefree CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
      'CREATE DATABASE coursefree_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;',
      "CREATE USER 'coursefree'@'127.0.0.1' IDENTIFIED BY '"+pass+"';",
      "GRANT ALL PRIVILEGES ON coursefree.* TO 'coursefree'@'127.0.0.1';",
      "GRANT ALL PRIVILEGES ON coursefree_test.* TO 'coursefree'@'127.0.0.1';",
    ].join('\n')+'\n');
    execFileSync(exe, ['--defaults-file='+config,'--initialize'], {windowsHide:true});
  }
  if (!(await listening())) {
    const args = ['--defaults-file='+config];
    if (init) args.push('--init-file='+forward(path.join(root,'setup.sql')));
    const child = spawn(exe,args,{detached:true,windowsHide:true,stdio:'ignore',cwd:root});
    child.unref();
    for (let n=0;n<120 && !(await listening());n++)
      await new Promise(r=>setTimeout(r,250));
  }
  if (!(await listening())) throw Error('MySQL startup failed. See .local-mysql/mysql.log');
  if (init) {
    execFileSync(path.join(bin,'mysql.exe'),['--defaults-file='+path.join(root,'admin.cnf'),'-N','-e','SELECT @@port, @@datadir; SHOW DATABASES;'],{windowsHide:true,stdio:'inherit'});
    fs.unlinkSync(path.join(root,'setup.sql'));
  }
}
main().catch(err=>{ console.error(err.message); process.exitCode=1; });

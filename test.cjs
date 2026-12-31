const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {join} = require('node:path')
const {spawnSync} = require('node:child_process')
test('discover, override IDs and route chat locally', t => {
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'models-'))
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}))
  const hub = join(dir,'hub')
  const snapshot = join(hub,'models--org--mini/snapshots/abc')
  fs.mkdirSync(snapshot,{recursive:true})
  for (const file of ['Inkling-2-Mini-IQ4_NL.gguf','mmproj-mini.gguf'])
    fs.writeFileSync(join(snapshot,file),'GGUF')
  fs.writeFileSync(join(dir,'llama-cli'),'#!/bin/sh\necho "$@"\n',{mode:0o755})
  function run(...args) {
    return spawnSync(process.env.TEST_BIN || join(__dirname,'local-models'),args,
      {encoding:'utf8',env:{HOME:dir,HF_HUB_CACHE:hub,PATH:dir+':'+process.env.PATH}})
  }
  assert.match(run('ls').stdout,/^1 +inkling/m)
  assert.doesNotMatch(run('ls').stdout,/mmproj/)
  const part = i => join(snapshot, `Qwen4-35B-A3B-Q4_K_M-0000${i}-of-00003.gguf`)
  for (const i of [1,3]) fs.writeFileSync(part(i),'GGUF')
  assert.doesNotMatch(run('ls').stdout,/Qwen4/i)
  fs.writeFileSync(part(2),'GGUF')
  assert.equal(run('ls').stdout.split('\n').filter(line => /Qwen4/i.test(line)).length,1)
  assert.ok(run('run','qwen4','--chat').stdout.includes(part(1)))
  assert.match(run('run','1','--chat').stdout,/Inkling-2-Mini-IQ4_NL.gguf/)
  assert.equal(run('run','1','--chat').stdout,run('run','inkling','--chat').stdout)
  const config=join(dir,'.config/local-models')
  fs.mkdirSync(config,{recursive:true})
  fs.writeFileSync(join(config,'ids.json'),'{"inkling":42}')
  assert.equal(run('run','42','--chat').status,0)
  assert.equal(run('run','1','--browser').status,2)
})

test('Claude mode selects a local GGUF, forwards options and stops the server', t => {
  const dir = fs.mkdtempSync(join(require('node:os').tmpdir(), 'claude-test-'))
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}))
  const hub = join(dir,'hub')
  const repo = join(hub,'models--mlx-community--example/snapshots/abc')
  fs.mkdirSync(repo,{recursive:true})
  fs.writeFileSync(join(repo,'config.json'),'{}')
  fs.writeFileSync(join(repo,'Qwen4-35B-A3B-Q4_K_M.gguf'),'GGUF')
  const run = (...args) => spawnSync(process.env.TEST_BIN || join(__dirname,'local-models'),
    ['run', ...args], {encoding:'utf8',timeout:10000,
      env:{HOME:dir,HF_HUB_CACHE:hub,PATH:dir+':'+process.env.PATH,ANTHROPIC_API_KEY:'original'}})
  assert.match(run('example','--claude').stderr,/GGUF/)
  assert.equal(run('5','--claude','--chat').status,2)
  fs.writeFileSync(join(dir,'llama-server'), `#!/usr/bin/env python3
import sys, http.server
port = int(sys.argv[sys.argv.index('--port')+1])
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
http.server.HTTPServer(('127.0.0.1',port),Handler).serve_forever()
`,{mode:0o755})
  fs.writeFileSync(join(dir,'claude'), `#!/usr/bin/env python3
import os,sys,json
assert os.environ['ANTHROPIC_API_KEY'] != 'original'
print(json.dumps([os.environ['ANTHROPIC_BASE_URL'],sys.argv[1:]]))
sys.exit(7)
`,{mode:0o755})
  const result = run('5','--claude','--','-p','hello')
  assert.equal(result.status,7,result.stderr)
  const [url,args] = JSON.parse(result.stdout)
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
  assert.equal(args[args.indexOf('--model')+1],'qwen4')
  assert.equal(args[args.indexOf('--permission-mode')+1],'manual')
  assert.ok(args.includes('Edit') && !args.includes('Bash'))
  assert.deepEqual(args.slice(-2),['-p','hello'])
})

test('image discovery, prompts, validation and saved output', t => {
  const home = fs.mkdtempSync(join(require('node:os').tmpdir(), 'image-'))
  t.after(() => fs.rmSync(home, {recursive:true, force:true}))
  const models = join(home,'.ollama/models')
  const folder = join(models,'manifests/registry.ollama.ai/x/flux2-klein')
  fs.mkdirSync(folder,{recursive:true})
  fs.mkdirSync(join(models,'blobs'))
  const hash = 'a'.repeat(64)
  fs.writeFileSync(join(folder,'4b'), JSON.stringify({config:{digest:'sha256:'+hash},layers:[]}))
  fs.writeFileSync(join(models,'blobs','sha256-'+hash),'{"capabilities":["image"]}')
  const fake = join(home,'ollama')
  fs.writeFileSync(fake,`#!/usr/bin/env python3
import os,json,http.server
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
    def do_POST(self):
        with open(os.environ['HOME']+'/request','wb') as f:
            f.write(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"image":"iVBORw0KGgo="}')
http.server.HTTPServer(('127.0.0.1',int(os.environ['OLLAMA_HOST'].split(':')[1])),Handler).serve_forever()
`,{mode:0o755})
  const run = (args,input='') => spawnSync(process.env.TEST_BIN || join(__dirname,'local-models'),args,
    {input,cwd:home,encoding:'utf8',timeout:10000,env:{HOME:home,PATH:process.env.PATH,LOCAL_MODELS_IMAGE_OLLAMA:fake}})
  assert.match(run(['ls']).stdout,/^4 +flux2-klein:4b .*image/m)
  assert.equal(run(['run','4','--chat']).status,2)
  const result = run(['run','4','--image'],'\n'.repeat(5))
  assert.equal(result.status,0,result.stderr)
  const request = () => JSON.parse(fs.readFileSync(join(home,'request')))
  assert.equal(request().model,'x/flux2-klein:4b')
  const suggestion = result.stdout.match(/Description \[(.+?)\]:/)[1]
  assert.equal(request().prompt,suggestion)
  assert.equal(suggestion.split(', ').length,3)
  assert.equal(request().width,512)
  assert.equal(request().steps,4)
  assert.equal(fs.readdirSync(home).filter(name => name.endsWith('.png')).length,1)
  assert.match(result.stdout,/Portrait/)
  assert.match(result.stdout,/Landscape/)
  for (const [choice,w,h] of [[3,512,768],[4,768,512],[5,576,1024],[6,1024,576],[2,1024,1024]]) {
    const preset=run(['run','4','--image'], '\n'+choice+'\n\n\n\n')
    assert.equal(preset.status,0,preset.stderr)
    assert.deepEqual([request().width,request().height],[w,h])
  }
  const custom=run(['run','flux2-klein:4b','--image'],'blue lake\n513x511\n7\n768x512\n0\n6\n42\n~/Drafts\n')
  assert.equal(custom.status,0,custom.stderr)
  assert.deepEqual(request(),{model:'x/flux2-klein:4b',prompt:'blue lake',width:768,height:512,steps:6,options:{seed:42},stream:false})
  assert.equal(fs.readdirSync(join(home,'Drafts')).length,1)
})

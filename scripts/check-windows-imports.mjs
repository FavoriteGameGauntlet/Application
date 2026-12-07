import { execFileSync } from 'child_process'

const binary = process.argv[2]
const imports = execFileSync('llvm-readobj', ['--coff-imports', binary], {
	encoding: 'utf8',
})

if (!/^\s*Name: .+\.dll\s*$/im.test(imports)) {
	throw new Error(`Could not read DLL imports from ${binary}`)
}

if (/^\s*Name: vertdll\.dll\s*$/im.test(imports)) {
	throw new Error(`${binary} imports vertdll.dll`)
}

console.log(`${binary} does not import vertdll.dll`)

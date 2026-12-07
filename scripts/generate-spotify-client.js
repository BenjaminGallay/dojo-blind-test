import { mkdir, readFile, writeFile } from "fs/promises";

const openapi = JSON.parse(
  await readFile(new URL("../openapi.json", import.meta.url), "utf-8")
);

const targetDirectory = "src/lib/spotify/model";

async function generateSpotifyClient() {
  console.log("\nLaunched generate-spotify-client script");
  console.log('Generating Spotify client from OpenApi spec file...\n')
  await mkdir(targetDirectory, { recursive: true }); // Generate target directory

  const schemas = openapi.components.schemas;
  const typesToGenerate = Object.keys(schemas);

  for (const typeName of typesToGenerate) {
    const typeSchema = schemas[typeName];
    generateType(typeName, typeSchema);
  }
}

function generateType(typeName, typeSchema) {
  console.log(`Generating type ${typeName}...`);

  const generatedCode = getGeneratedCode(typeName, typeSchema);

  writeFile(`${targetDirectory}/${typeName}.ts`, generatedCode);
}

function getGeneratedCode(typeName, typeSchema) {
  const imports = new Set();
  const generatedType = getGeneratedType(typeSchema, imports);

  const importStatements = [...imports].map(name =>
    `import { ${name} } from "./${name}";`
  ).join('\n');

  const code = (importStatements ? importStatements + '\n\n' : '') +
    `export type ${typeName} = ${generatedType};`;

  return code + '\n';
}

function getRefName(ref) {
  return ref.split('/').pop();
}

function getGeneratedType(schema, imports, parentRequired) {
  // $ref: the field references another schema
  if (schema.$ref) {
    const name = getRefName(schema.$ref);
    imports.add(name);
    return name;
  }

  // enum: a finite set of allowed values
  if (schema.enum) {
    return schema.enum.map(v => JSON.stringify(v)).join(' | ');
  }

  // oneOf: a union of types
  if (schema.oneOf) {
    const parts = schema.oneOf.map(s => getGeneratedType(s, imports));
    return '(' + parts.join(' | ') + ')';
  }

  // allOf: an intersection of types
  if (schema.allOf) {
    const parts = schema.allOf.map(s =>
      getGeneratedType(s, imports, schema.required)
    );
    return parts.join(' & ');
  }

  // Simple types and structured types
  switch (schema.type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "array":
      if (schema.items) {
        return getGeneratedType(schema.items, imports) + "[]";
      }
      return "any[]";
    case "object":
      if (schema.properties) {
        return generateObjectLiteral(schema, imports, parentRequired);
      }
      return "{}";
  }

  return "any";
}

function generateObjectLiteral(schema, imports, parentRequired) {
  const required = [
    ...new Set([...(parentRequired || []), ...(schema.required || [])]),
  ];
  const props = schema.properties;
  const lines = Object.keys(props).map(name => {
    const propSchema = props[name];
    const type = getGeneratedType(propSchema, imports);
    const optional = required.includes(name) ? "" : "?";
    return `  ${name}${optional}: ${type};`;
  });
  if (lines.length === 0) return "{}";
  return `{\n${lines.join("\n")}\n}`;
}

generateSpotifyClient();

//! Safe parametric expression parser & evaluator supporting units (`mm`, `cm`, `m`, `in`, `deg`, `rad`),
//! constants (`PI`, `TAU`, `E`), engineering functions (`sin`, `cos`, `tan`, `sqrt`, `abs`, `min`, `max`, `floor`, `ceil`, `round`),
//! and cross-parameter variable references.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UnitKind {
    Mm,
    Cm,
    In,
    Deg,
    Unitless,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParameterEntry {
    pub id: String,
    pub name: String,
    pub expression: String,
    pub unit: UnitKind,
    pub value: f64,
    pub comment: String,
}

#[derive(Debug, Error, Clone, PartialEq)]
pub enum EvalError {
    #[error("Empty expression")]
    EmptyExpression,
    #[error("Unexpected token at position {0}: '{1}'")]
    UnexpectedToken(usize, String),
    #[error("Unknown variable or function '{0}'")]
    UnknownIdentifier(String),
    #[error("Circular dependency detected involving '{0}'")]
    CircularDependency(String),
    #[error("Division by zero")]
    DivisionByZero,
    #[error("Unbalanced parentheses")]
    UnbalancedParentheses,
}

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(f64),
    Ident(String),
    Plus,
    Minus,
    Star,
    Slash,
    Caret,
    LParen,
    RParen,
    Comma,
}

fn unit_scale_to_mm_or_deg(suffix: &str) -> Option<f64> {
    match suffix {
        "mm" => Some(1.0),
        "cm" => Some(10.0),
        "m" => Some(1000.0),
        "in" | "inch" => Some(25.4),
        "deg" => Some(1.0),
        "rad" => Some(180.0 / std::f64::consts::PI),
        _ => None,
    }
}

fn tokenize(input: &str) -> Result<Vec<Token>, EvalError> {
    let chars: Vec<char> = input.chars().collect();
    let mut tokens = Vec::new();
    let mut i = 0;

    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        if c.is_ascii_digit() || c == '.' {
            let start = i;
            let mut seen_dot = c == '.';
            i += 1;
            while i < chars.len() && (chars[i].is_ascii_digit() || (!seen_dot && chars[i] == '.')) {
                if chars[i] == '.' {
                    seen_dot = true;
                }
                i += 1;
            }
            let num_str: String = chars[start..i].iter().collect();
            let mut val: f64 = num_str
                .parse()
                .map_err(|_| EvalError::UnexpectedToken(start, num_str))?;

            // Optional attached unit suffix e.g. `24.5mm` or `2 in`
            let ws_saved = i;
            while i < chars.len() && chars[i] == ' ' {
                i += 1;
            }
            let unit_start = i;
            while i < chars.len() && chars[i].is_ascii_alphabetic() {
                i += 1;
            }
            if i > unit_start {
                let suffix: String = chars[unit_start..i].iter().collect();
                if let Some(scale) = unit_scale_to_mm_or_deg(&suffix) {
                    val *= scale;
                } else {
                    i = ws_saved;
                }
            } else {
                i = ws_saved;
            }
            tokens.push(Token::Number(val));
            continue;
        }

        if c.is_ascii_alphabetic() || c == '_' {
            let start = i;
            i += 1;
            while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let ident: String = chars[start..i].iter().collect();
            tokens.push(Token::Ident(ident));
            continue;
        }

        match c {
            '+' => tokens.push(Token::Plus),
            '-' => tokens.push(Token::Minus),
            '*' => tokens.push(Token::Star),
            '/' => tokens.push(Token::Slash),
            '^' => tokens.push(Token::Caret),
            '(' => tokens.push(Token::LParen),
            ')' => tokens.push(Token::RParen),
            ',' => tokens.push(Token::Comma),
            _ => return Err(EvalError::UnexpectedToken(i, c.to_string())),
        }
        i += 1;
    }

    if tokens.is_empty() {
        return Err(EvalError::EmptyExpression);
    }
    Ok(tokens)
}

struct Parser<'a> {
    tokens: &'a [Token],
    pos: usize,
    vars: &'a HashMap<String, f64>,
}

impl<'a> Parser<'a> {
    fn peek(&self) -> Option<&'a Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Option<&'a Token> {
        let t = self.tokens.get(self.pos);
        if t.is_some() {
            self.pos += 1;
        }
        t
    }

    fn parse_expr(&mut self) -> Result<f64, EvalError> {
        let mut left = self.parse_term()?;
        while let Some(tok) = self.peek() {
            match tok {
                Token::Plus => {
                    self.next();
                    left += self.parse_term()?;
                }
                Token::Minus => {
                    self.next();
                    left -= self.parse_term()?;
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_term(&mut self) -> Result<f64, EvalError> {
        let mut left = self.parse_power()?;
        while let Some(tok) = self.peek() {
            match tok {
                Token::Star => {
                    self.next();
                    left *= self.parse_power()?;
                }
                Token::Slash => {
                    self.next();
                    let denom = self.parse_power()?;
                    if denom.abs() < 1e-15 {
                        return Err(EvalError::DivisionByZero);
                    }
                    left /= denom;
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_power(&mut self) -> Result<f64, EvalError> {
        let base = self.parse_unary()?;
        if matches!(self.peek(), Some(Token::Caret)) {
            self.next();
            let exp = self.parse_power()?;
            Ok(base.powf(exp))
        } else {
            Ok(base)
        }
    }

    fn parse_unary(&mut self) -> Result<f64, EvalError> {
        match self.peek() {
            Some(Token::Plus) => {
                self.next();
                self.parse_unary()
            }
            Some(Token::Minus) => {
                self.next();
                Ok(-self.parse_unary()?)
            }
            _ => self.parse_primary(),
        }
    }

    fn parse_primary(&mut self) -> Result<f64, EvalError> {
        match self.next() {
            Some(Token::Number(n)) => Ok(*n),
            Some(Token::LParen) => {
                let v = self.parse_expr()?;
                if !matches!(self.next(), Some(Token::RParen)) {
                    return Err(EvalError::UnbalancedParentheses);
                }
                Ok(v)
            }
            Some(Token::Ident(name)) => {
                if matches!(self.peek(), Some(Token::LParen)) {
                    self.next(); // consume '('
                    let mut args = Vec::new();
                    if !matches!(self.peek(), Some(Token::RParen)) {
                        loop {
                            args.push(self.parse_expr()?);
                            if matches!(self.peek(), Some(Token::Comma)) {
                                self.next();
                            } else {
                                break;
                            }
                        }
                    }
                    if !matches!(self.next(), Some(Token::RParen)) {
                        return Err(EvalError::UnbalancedParentheses);
                    }
                    eval_function(name, &args)
                } else {
                    match name.as_str() {
                        "PI" | "pi" => Ok(std::f64::consts::PI),
                        "TAU" | "tau" => Ok(std::f64::consts::TAU),
                        "E" => Ok(std::f64::consts::E),
                        _ => self
                            .vars
                            .get(name)
                            .copied()
                            .ok_or_else(|| EvalError::UnknownIdentifier(name.clone())),
                    }
                }
            }
            other => Err(EvalError::UnexpectedToken(
                self.pos,
                format!("{:?}", other),
            )),
        }
    }
}

fn eval_function(name: &str, args: &[f64]) -> Result<f64, EvalError> {
    let deg_to_rad = |d: f64| d * std::f64::consts::PI / 180.0;
    match (name, args.len()) {
        ("sin", 1) => Ok(deg_to_rad(args[0]).sin()),
        ("cos", 1) => Ok(deg_to_rad(args[0]).cos()),
        ("tan", 1) => Ok(deg_to_rad(args[0]).tan()),
        ("sqrt", 1) => Ok(args[0].max(0.0).sqrt()),
        ("abs", 1) => Ok(args[0].abs()),
        ("floor", 1) => Ok(args[0].floor()),
        ("ceil", 1) => Ok(args[0].ceil()),
        ("round", 1) => Ok(args[0].round()),
        ("min", 2) => Ok(args[0].min(args[1])),
        ("max", 2) => Ok(args[0].max(args[1])),
        ("pow", 2) => Ok(args[0].powf(args[1])),
        _ => Err(EvalError::UnknownIdentifier(name.to_string())),
    }
}

pub fn evaluate_expression(expr: &str, vars: &HashMap<String, f64>) -> Result<f64, EvalError> {
    let tokens = tokenize(expr)?;
    let mut parser = Parser {
        tokens: &tokens,
        pos: 0,
        vars,
    };
    let result = parser.parse_expr()?;
    if parser.pos < tokens.len() {
        return Err(EvalError::UnexpectedToken(
            parser.pos,
            format!("{:?}", tokens[parser.pos]),
        ));
    }
    Ok(result)
}

pub fn resolve_parameter_table(
    entries: &mut [ParameterEntry],
) -> Result<HashMap<String, f64>, EvalError> {
    let expr_map: HashMap<String, String> = entries
        .iter()
        .map(|e| (e.name.clone(), e.expression.clone()))
        .collect();
    let mut resolved: HashMap<String, f64> = HashMap::new();
    let mut visiting: HashSet<String> = HashSet::new();

    fn resolve_one(
        name: &str,
        expr_map: &HashMap<String, String>,
        resolved: &mut HashMap<String, f64>,
        visiting: &mut HashSet<String>,
    ) -> Result<f64, EvalError> {
        if let Some(&v) = resolved.get(name) {
            return Ok(v);
        }
        if !visiting.insert(name.to_string()) {
            return Err(EvalError::CircularDependency(name.to_string()));
        }
        let expr = expr_map
            .get(name)
            .ok_or_else(|| EvalError::UnknownIdentifier(name.to_string()))?;

        // Pre-resolve referenced identifiers
        let tokens = tokenize(expr)?;
        for tok in &tokens {
            if let Token::Ident(id) = tok {
                if expr_map.contains_key(id) && !resolved.contains_key(id) {
                    resolve_one(id, expr_map, resolved, visiting)?;
                }
            }
        }
        let val = evaluate_expression(expr, resolved)?;
        visiting.remove(name);
        resolved.insert(name.to_string(), val);
        Ok(val)
    }

    for entry in entries.iter() {
        resolve_one(&entry.name, &expr_map, &mut resolved, &mut visiting)?;
    }
    for entry in entries.iter_mut() {
        if let Some(&v) = resolved.get(&entry.name) {
            entry.value = v;
        }
    }
    Ok(resolved)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_units_and_formulas() {
        let mut params = vec![
            ParameterEntry {
                id: "p1".into(),
                name: "width".into(),
                expression: "80 mm".into(),
                unit: UnitKind::Mm,
                value: 0.0,
                comment: "Enclosure outer width".into(),
            },
            ParameterEntry {
                id: "p2".into(),
                name: "wall".into(),
                expression: "3.2 mm".into(),
                unit: UnitKind::Mm,
                value: 0.0,
                comment: "Wall thickness".into(),
            },
            ParameterEntry {
                id: "p3".into(),
                name: "inner_w".into(),
                expression: "width - wall * 2".into(),
                unit: UnitKind::Mm,
                value: 0.0,
                comment: "Cavity width".into(),
            },
        ];
        let map = resolve_parameter_table(&mut params).unwrap();
        assert!((map["inner_w"] - 73.6).abs() < 1e-9);
    }
}

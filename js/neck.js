// ============================================================
// Bass neck
// ============================================================

// All measurements are in the units of the SVG viewBox set in the HTML
const NUT_X          = 70;               // left end of the neck
const LAST_FRET_X    = 1375;
const NECK_TOP       = 10;
const NECK_HEIGHT    = 192;
const NECK_WIDTH     = LAST_FRET_X - NUT_X + 20;    // runs a little past the last fret
const STRING_SPACING = 48;
const STRING_WIDTHS  = [ 5, 4, 3, 2 ];             // E is the thickest
const MARKED_FRETS   = [ 3, 5, 7, 9, 12, 15, 17, 19, 21 ];

// Real frets get closer together as you go up the neck
// Each fret shortens the string by the twelfth root of 2
// SCALE_LENGTH is chosen so that fret 22 lands exactly on LAST_FRET_X
const SCALE_LENGTH = ( LAST_FRET_X - NUT_X ) / ( 1 - Math.pow( 2, -LAST_FRET / 12 ) );

// Horizontal position of a fret wire
function FretWireX( fret )
{
	return NUT_X + SCALE_LENGTH * ( 1 - Math.pow( 2, -fret / 12 ) );
}

// Horizontal position of a note, halfway between two fret wires
function NoteX( fret )
{
	if( fret === 0 )
	{
		return NUT_X - 34;    // open strings sit to the left of the nut
	}
	return ( FretWireX( fret - 1 ) + FretWireX( fret ) ) / 2;
}

// Vertical position of a string, with G at the top like in tablature
function StringY( string )
{
	return 34 + ( 3 - string ) * STRING_SPACING;
}

// Creates one SVG shape, sets its attributes and adds it to a parent element
// Plain createElement does not work for SVG, it needs this namespace address
function AddSvg( parent, tag, attributes, text )
{
	const element = document.createElementNS( 'http://www.w3.org/2000/svg', tag );

	for( const [ name, value ] of Object.entries( attributes ) )
	{
		element.setAttribute( name, value );
	}
	if( text !== undefined )
	{
		element.textContent = text;
	}

	parent.appendChild( element );
	return element;
}

// The wood, frets, nut, position dots and strings
function DrawWoodAndStrings( neck )
{
	AddSvg( neck, 'rect', { x: NUT_X, y: NECK_TOP, width: NECK_WIDTH, height: NECK_HEIGHT, fill: '#3a2c24' } );

	for( let fret = 1; fret <= LAST_FRET; fret++ )
	{
		AddSvg( neck, 'rect', { x: FretWireX( fret ) - 1.5, y: NECK_TOP, width: 3, height: NECK_HEIGHT, fill: '#857f76' } );
	}

	// Nut
	AddSvg( neck, 'rect', { x: NUT_X - 6, y: NECK_TOP, width: 9, height: NECK_HEIGHT, fill: '#a89f8c' } );

	// Position dots, two of them at fret 12 to mark the octave
	for( const fret of MARKED_FRETS )
	{
		const dotHeights = ( fret === 12 ) ? [ 58, 154 ] : [ 106 ];
		for( const y of dotHeights )
		{
			AddSvg( neck, 'circle', { cx: NoteX( fret ), cy: y, r: 7, fill: '#6f675b' } );
		}
	}

	STRING_WIDTHS.forEach( ( width, string ) =>
	{
		AddSvg( neck, 'rect', { x: NUT_X, y: StringY( string ) - width / 2, width: NECK_WIDTH, height: width, fill: '#77736c' } );
	} );
}

// The line from root to third to fifth
function DrawShapeLine( neck, shape, extra = {} )
{
	const points = shape
		.map( position => `${NoteX( position.fret )},${StringY( position.string )}` )
		.join( ' ' );

	AddSvg( neck, 'polyline', {
		points,
		fill              : 'none',
		stroke            : '#f0e4c6',
		'stroke-width'    : 4,
		'stroke-linejoin' : 'round',
		...extra,
	} );
}

// The empty group that every marker is built in
function AddMarkerGroup( neck, string, fret )
{
	return AddSvg( neck, 'g', { class: 'note', 'data-string': string, 'data-fret': fret } );
}

// A marker with one circle and a label
function DrawSimpleNote( neck, string, fret, { fill, ring, textColor, label, fontSize } )
{
	const x      = NoteX( fret );
	const y      = StringY( string );
	const marker = AddMarkerGroup( neck, string, fret );

	AddSvg( marker, 'circle', { cx: x, cy: y, r: 14, fill, stroke: ring, 'stroke-width': 2 } );
	AddSvg( marker, 'text', { x, y: y + 1, 'font-size': fontSize, fill: textColor }, label );
}

// Notes view: light markers for natural notes, dark ones for sharps and flats
function DrawPlainNote( neck, string, fret )
{
	const label     = noteNames[ NoteAt( string, fret ) ];
	const isNatural = label.length === 1;

	DrawSimpleNote( neck, string, fret, {
		fill      : ( isNatural === true ) ? '#a8977a' : '#1c1a19',
		ring      : ( isNatural === true ) ? '#1c1a19' : '#6e6862',
		textColor : ( isNatural === true ) ? '#15120f' : '#d6d0c6',
		label,
		fontSize  : 13,
	} );
}

// Six colors, so neighboring pitches never share one
const PITCH_COLORS = [ '#b5776b', '#7894b0', '#a99a62', '#9a80ac', '#7ba184', '#b88a5e' ];

// Pitches view: places with the same pitch share a color
// A pitch with only one place stays dark
function DrawPitchNote( neck, string, fret )
{
	const pitch    = PitchAt( string, fret );
	const isShared = PlacesFor( pitch ).length > 1;

	DrawSimpleNote( neck, string, fret, {
		fill      : ( isShared === true ) ? PITCH_COLORS[ pitch % 6 ] : '#1c1a19',
		ring      : ( isShared === true ) ? '#1c1a19' : '#6e6862',
		textColor : ( isShared === true ) ? '#15120f' : '#d6d0c6',
		label     : PitchName( pitch ),
		fontSize  : 11.5,
	} );
}

// Fades the markers that do not match and joins the places of the chosen pitch
// Only changes what is already drawn, so it is safe to call while the mouse moves
function HighlightPitches()
{
	// The mouse wins over a pinned pitch, and both win over the string count filter
	const chosen = hoveredPitch ?? pinnedPitch;

	for( const marker of document.querySelectorAll( '#neck .note' ) )
	{
		const pitch = PitchAt( Number( marker.dataset.string ), Number( marker.dataset.fret ) );

		let isLit = true;
		if( chosen !== null )
		{
			isLit = pitch === chosen;
		}
		else if( stringCount !== 0 )
		{
			isLit = PlacesFor( pitch ).length === stringCount;
		}

		marker.setAttribute( 'opacity', ( isLit === true ) ? 1 : 0.18 );
	}

	const link = document.getElementById( 'pitch-link' );
	link.replaceChildren();
	if( ( chosen !== null ) && ( PlacesFor( chosen ).length > 1 ) )
	{
		DrawShapeLine( link, PlacesFor( chosen ) );
	}

	UpdatePitchInfo( chosen );
}

// One round marker with its note name, used by the triads view
// The root has a filled center and an outer ring, other notes have a single ring
function DrawNote( neck, string, fret, shape, root )
{
	const note      = NoteAt( string, fret );
	const isRoot    = note === root;
	const isInShape = ( shape !== null ) &&
		( shape.some( position => ( position.string === string ) && ( position.fret === fret ) ) === true );

	const x = NoteX( fret );
	const y = StringY( string );

	// While a shape is shown, fade the notes that are not part of it
	const opacity = ( ( shape !== null ) && ( isInShape === false ) ) ? 0.6 : 1;

	// A group holds the circles and the text so they fade and click as one
	// data-string and data-fret let the click handler know which note was hit
	const marker = AddMarkerGroup( neck, string, fret );
	marker.setAttribute( 'opacity', opacity );

	if( isRoot === true )
	{
		AddSvg( marker, 'circle', { cx: x, cy: y, r: 15, fill: '#1c1a19', stroke: '#d8cdb4', 'stroke-width': 2 } );
		AddSvg( marker, 'circle', { cx: x, cy: y, r: 11.5, fill: '#c2b293' } );
	}
	else
	{
		const ringColor = ( isInShape === true ) ? '#f0e4c6' : '#9a938a';
		AddSvg( marker, 'circle', { cx: x, cy: y, r: 14, fill: '#1c1a19', stroke: ringColor, 'stroke-width': 2 } );
	}

	const textColor = ( isRoot === true ) ? '#15120f' : '#d6d0c6';
	AddSvg( marker, 'text', { x, y: y + 1, 'font-size': 13, fill: textColor }, noteNames[ note ] );
}

// Lights up the note being played, pass null to switch the light off
function LightNote( position )
{
	document.getElementById( 'sounding' )?.remove();

	if( position === null )
	{
		return;
	}

	const { string, fret } = position;
	const x                = NoteX( fret );
	const y                = StringY( string );
	const light            = AddSvg( document.getElementById( 'neck' ), 'g', { id: 'sounding' } );

	AddSvg( light, 'circle', { cx: x, cy: y, r: 19, fill: '#fff0d2' } );
	AddSvg( light, 'text', { x, y: y + 1, 'font-size': 15, fill: '#15120f' }, noteNames[ NoteAt( string, fret ) ] );
}

// Numbers under the neck, circled where the neck has position dots
function DrawFretNumbers( neck )
{
	for( let fret = 0; fret <= LAST_FRET; fret++ )
	{
		if( MARKED_FRETS.includes( fret ) === true )
		{
			AddSvg( neck, 'circle', { cx: NoteX( fret ), cy: 232, r: 13, fill: 'none', stroke: '#8a857d', 'stroke-width': 1.5 } );
		}
		AddSvg( neck, 'text', { x: NoteX( fret ), y: 233, 'font-size': 13, fill: '#8a857d' }, fret );
	}
}

// The HTML for one codicon
function IconHtml( name )
{
	return `<i class="codicon codicon-${name}" aria-hidden="true"></i>`;
}

// The chord the neck is showing, from the progression while it plays, otherwise from the buttons
function ShownChord()
{
	if( playingChord !== null )
	{
		return playingChord;
	}

	// While stopped, the chords view shows the first chord, ready to play
	const first = ( view === 'chords' ) ? FirstChord() : null;
	return first ?? { root: rootNote, third: thirdSize, start: shapeStart, next: null };
}

// A dashed outline of the shape that comes next in the progression
function DrawNextShape( neck, chord )
{
	const shape = FindShape( chord.start, chord.third );

	for( const { string, fret } of shape )
	{
		const x = NoteX( fret );
		const y = StringY( string );

		AddSvg( neck, 'circle', {
			cx   : x, cy: y, r: 19,
			fill : 'none', stroke: '#c2b293', 'stroke-width': 2, 'stroke-dasharray': '4 4',
		} );

		// Names the note when there is no marker under the outline
		if( neck.querySelector( `.note[data-string="${string}"][data-fret="${fret}"]` ) === null )
		{
			AddSvg( neck, 'text', { x, y: y + 1, 'font-size': 13, fill: '#c2b293' }, noteNames[ NoteAt( string, fret ) ] );
		}
	}
}

// Writes the chord name and its notes next to the Shape lines button
function UpdateChordInfo( shape, chord )
{
	const quality = ( chord.third === MAJOR_THIRD ) ? 'major' : 'minor';
	const notes   = ChordNotes( chord.root, chord.third ).map( note => noteNames[ note ] ).join( IconHtml( 'arrow-right' ) );

	// A warning sign appears when lines are on but no shape fits, hovering it says why
	let warning = '';
	if( ( showShapeLines === true ) && ( shape === null ) )
	{
		const reason = ( chord.start.string === 3 )
			? 'No rising shape starts on the G string, click a root on E, A or D'
			: 'That shape runs past fret 22, click a lower root';
		warning      = `<i class="codicon codicon-warning" title="${reason}" aria-label="${reason}"></i>`;
	}

	ShowInfo( `<strong>${noteNames[ chord.root ]} ${quality}:</strong><span class="info-details">${notes}</span>${warning}` );
}

// Puts text in the space at the end of the second row
function ShowInfo( html )
{
	// innerHTML is safe here because all of this text comes from this file
	const info     = document.getElementById( 'chord-info' );
	info.innerHTML = html;
	// Hovering shows the full text, only needed when it was cut off
	info.title = ( info.scrollWidth > info.clientWidth ) ? info.textContent : '';
}

// Text for the pitches view
function UpdatePitchInfo( chosen )
{
	if( chosen !== null )
	{
		const places = PlacesFor( chosen )
			.reverse()    // highest string first
			.map( ( { string, fret } ) => `${STRING_NAMES[ string ]} ${( fret === 0 ) ? 'open' : 'fret ' + fret}` )
			.join( ', ' );
		const count  = PlacesFor( chosen ).length;

		ShowInfo( `<strong>${PitchName( chosen )}:</strong><span class="info-details">${count} ${( count === 1 ) ? 'place' : 'places'}, ${places}</span>` );
	}
	else if( stringCount !== 0 )
	{
		const strings = ( stringCount === 1 ) ? 'string' : 'strings';

		ShowInfo( `Pitches found on ${stringCount} ${strings}` );
	}
	else
	{
		ShowInfo( 'Hover a note to find every place with the same pitch, click to pin it' );
	}
}

// True for the two views that work with a chord shape
function ShowsShapes()
{
	return ( view === 'triads' ) || ( view === 'chords' );
}

// Highlights the buttons that match the current selection
function UpdateNeckButtons()
{
	const SetPressed = ( id, pressed ) =>
	{
		document.getElementById( id ).setAttribute( 'aria-pressed', pressed );
	};

	const isKeyUnused = ( view === 'chords' ) && ( UsesKey() === false );

	[ ...document.getElementById( 'root-buttons' ).children ].forEach( ( button, note ) =>
	{
		button.textContent = noteNames[ note ];    // switches between sharps and flats

		const key = SHARP_NAMES[ note ];

		button.title = ( key.length > 1 ) ? `Press Shift and ${key[ 0 ]}` : `Press ${key}`;

		button.disabled = isKeyUnused;

		button.setAttribute( 'aria-pressed', note === rootNote );
	} );

	SetPressed( 'major-button', thirdSize === MAJOR_THIRD );
	SetPressed( 'minor-button', thirdSize === MINOR_THIRD );
	SetPressed( 'sharps-button', noteNames === SHARP_NAMES );
	SetPressed( 'flats-button', noteNames === FLAT_NAMES );
	SetPressed( 'lines-button', showShapeLines );

	for( const button of document.querySelectorAll( '#view-switch button' ) )
	{
		button.setAttribute( 'aria-pressed', button.dataset.view === view );
	}

	for( const button of document.querySelectorAll( '.count-button' ) )
	{
		button.setAttribute( 'aria-pressed', Number( button.dataset.count ) === stringCount );
	}

	for( const element of document.querySelectorAll( '.triads-only' ) )
	{
		element.hidden = view !== 'triads';
	}

	for( const element of document.querySelectorAll( '.shape-only' ) )
	{
		element.hidden = ShowsShapes() === false;
	}

	document.getElementById( 'progression-panel' ).style.visibility = ( view === 'chords' ) ? 'visible' : 'hidden';

	for( const element of document.querySelectorAll( '.pitches-only' ) )
	{
		element.hidden = view !== 'pitches';
	}

	// visibility keeps the space, so the row does not change height
	document.getElementById( 'root-buttons' ).style.visibility = ( ShowsShapes() === true ) ? 'visible' : 'hidden';
}

// Redraws everything in the bass section
// Called after any change, which is simpler than updating single pieces
function DrawNeck()
{
	const neck  = document.getElementById( 'neck' );
	const chord = ShownChord();
	const tones = ChordNotes( chord.root, chord.third );

	// A playing progression always marks its shape, the button then only controls the line
	const wantsShape = ( ShowsShapes() === true ) && ( ( showShapeLines === true ) || ( view === 'chords' ) );
	const shape      = ( wantsShape === true ) ? FindShape( chord.start, chord.third ) : null;
	const next       = ( ShowsShapes() === true ) ? ( chord.next ?? null ) : null;

	neck.replaceChildren();    // erases the previous drawing

	// Order matters, later items are drawn on top of earlier ones
	DrawWoodAndStrings( neck );

	if( next !== null )
	{
		const faint = { opacity: 0.35, 'stroke-dasharray': '10 8' };
		DrawShapeLine( neck, FindShape( next.start, next.third ), faint );
	}

	if( ( shape !== null ) && ( showShapeLines === true ) )
	{
		DrawShapeLine( neck, shape );
	}

	// Empty layer where the pitches view draws its joining line
	AddSvg( neck, 'g', { id: 'pitch-link' } );

	// The chords view shows only the shape, the triads view shows the whole chord
	const IsShown = ( string, fret ) => ( ( view === 'chords' ) && ( shape !== null ) )
		? shape.some( position => ( position.string === string ) && ( position.fret === fret ) )
		: tones.includes( NoteAt( string, fret ) );

	for( let string = 0; string < 4; string++ )
	{
		for( let fret = 0; fret <= LAST_FRET; fret++ )
		{
			if( view === 'notes' )
			{
				DrawPlainNote( neck, string, fret );
			}
			else if( view === 'pitches' )
			{
				DrawPitchNote( neck, string, fret );
			}
			else if( IsShown( string, fret ) === true )
			{
				DrawNote( neck, string, fret, shape, chord.root );
			}
		}
	}

	// Drawn after the markers so the outlines sit around them
	if( next !== null )
	{
		DrawNextShape( neck, next );
	}

	DrawFretNumbers( neck );

	UpdateNeckButtons();

	if( ShowsShapes() === true )
	{
		UpdateChordInfo( shape, chord );
	}
	else if( view === 'notes' )
	{
		ShowInfo( 'Every note on the neck, click one to hear it' );
	}
	else
	{
		HighlightPitches();
	}

	SaveSettings();
}
